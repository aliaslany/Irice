/** Focused local-only browser proof for center-specific prices and stale quote rejection. */
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import postgres from 'postgres';

const site = new URL(process.env.BASE_URL ?? 'http://127.0.0.1:3000');
const database = new URL(process.env.DATABASE_URL ?? '');
const loopback = (host) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
assert(site.protocol === 'http:' && loopback(site.hostname), 'Only a local HTTP preview is allowed');
assert(loopback(database.hostname) && database.pathname === '/irice_admin_preview', 'Use only the disposable irice_admin_preview database');
assert(process.env.PICKUP_PRICING_ALLOW_TEST_DATA === 'yes', 'Set PICKUP_PRICING_ALLOW_TEST_DATA=yes to create local fixtures');
assert(process.env.SESSION_SECRET?.startsWith('local-test-'), 'Use a throwaway local SESSION_SECRET');
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const run = randomUUID().slice(0, 8);
const slug = `pickup-price-${run}`;
const fixtureName = `برنج قیمت تحویل آزمایش محلی ${run}`;
const cartToken = randomUUID();
const mobile = `0912${Math.floor(1000000 + Math.random() * 8999999)}`;
const couponCode = `PRICE-${run.toUpperCase()}`;
const errors = [];
let browser;
let customerId;
let varietyId;
let centerIds = [];
let releasePending = () => {};

async function waitForAmount(page, name, expected) {
  await page.waitForFunction(({ name, expected }) => document.querySelector(`input[name="${name}"]`)?.value === String(expected), { name, expected });
}

try {
  const [method] = await sql`select id from shipping_methods where code='in_person' and is_active=true and deleted_at is null`;
  assert(method, 'Seed an active in-person shipping method in the local preview');
  const [customer] = await sql`insert into customers (mobile,points_balance_cache) values (${mobile},1000) returning id`;
  customerId = customer.id;
  const [variety] = await sql`insert into varieties (slug,name_fa,grain_type,is_published) values (${slug},${fixtureName},'long',true) returning id`;
  varietyId = variety.id;
  const lotRows = await sql`
    insert into lots (variety_id,code,origin_province,origin_city,harvest_year,grade,price_per_kg_rial,quantity_on_hand_g,status)
    values (${varietyId},${`POLD-${run}`},'گیلان','تالش',1405,'momtaz',1000000,1000,'active'),
           (${varietyId},${`PNEW-${run}`},'گیلان','تالش',1406,'momtaz',2000000,1000,'active') returning id,code
  `;
  const oldLot = lotRows.find((row) => row.code.startsWith('POLD-'));
  const newLot = lotRows.find((row) => row.code.startsWith('PNEW-'));
  await sql`insert into skus (lot_id,pack_size_g,price_rial,is_active) values (${oldLot.id},1000,1000000,true),(${newLot.id},1000,2000000,true)`;
  const centers = await sql`
    insert into pickup_locations (title_fa,address_fa,city,province,phone,operating_hours_fa,is_active,sort_order)
    values (${`مرکز قیمت قدیم ${run}`},'نشانی ساختگی محلی','تالش','گیلان','09120000000','۹ تا ۱۷',true,-20001),
           (${`مرکز قیمت جدید ${run}`},'نشانی ساختگی محلی','تالش','گیلان','09120000000','۹ تا ۱۷',true,-20000) returning id,sort_order
  `;
  centerIds = centers.map((center) => center.id);
  const oldCenter = centers.find((center) => center.sort_order === -20001);
  const newCenter = centers.find((center) => center.sort_order === -20000);
  await sql`insert into pickup_location_inventory (pickup_location_id,lot_id,quantity_on_hand_g) values (${oldCenter.id},${oldLot.id},1000),(${newCenter.id},${newLot.id},1000)`;
  const [cart] = await sql`insert into carts (cart_token,customer_id) values (${cartToken},${customerId}) returning id`;
  await sql`insert into cart_items (cart_id,variety_id,pack_size_g,quantity) values (${cart.id},${varietyId},1000,1)`;
  await sql`insert into addresses (customer_id,recipient_name,recipient_mobile,province,city,line1,is_default) values (${customerId},'خریدار آزمایش قیمت',${mobile},'گیلان','تالش','نشانی ساختگی آزمایش محلی',true)`;
  await sql`insert into coupons (code,discount_type,discount_value,is_active) values (${couponCode},'percentage',10,true)`;

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1200, height: 1600 } });
  const payload = `${customerId}.${Date.now() + 3600000}`;
  const session = `${payload}.${createHmac('sha256', process.env.SESSION_SECRET).update(payload).digest('hex')}`;
  await context.addCookies([
    { name: 'irice_session', value: session, url: site.origin, httpOnly: true, sameSite: 'Lax' },
    { name: 'irice_cart', value: cartToken, url: site.origin, httpOnly: true, sameSite: 'Lax' },
  ]);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/(trustseal\.enamad\.ir|fonts\.googleapis\.com|fonts\.gstatic\.com|cloudflareinsights\.com)/, (route) => route.abort());
  // Confirm the running server sees the guarded database before attempting checkout.
  await page.goto(`${site.origin}/rice/${slug}`);
  await page.getByRole('heading', { name: fixtureName, exact: true }).waitFor();
  await page.goto(`${site.origin}/checkout`);
  await waitForAmount(page, 'expectedSubtotalRial', 1000000);
  await page.getByRole('button', { name: /تحویل حضوری در انبار/ }).click();
  await page.locator(`input[name="pickupLocationSelection"][value="${oldCenter.id}"]`).check();
  await waitForAmount(page, 'expectedTotalRial', 1000000);
  const submit = page.getByRole('button', { name: 'پرداخت آنلاین و انتقال به شاپرک', exact: true });
  assert.equal(await submit.isEnabled(), true);

  let holdNextQuote = true;
  let resolveArrival;
  let rejectArrival;
  const arrived = new Promise((resolve, reject) => { resolveArrival = resolve; rejectArrival = reject; });
  const pending = new Promise((resolve) => { releasePending = resolve; });
  await page.route('**/checkout', async (route) => {
    if (!holdNextQuote || route.request().method() !== 'POST' || !route.request().headers()['next-action']) return route.continue();
    holdNextQuote = false;
    try {
      const response = await route.fetch();
      resolveArrival(response.status());
      await pending;
      await route.fulfill({ response });
    } catch (error) { rejectArrival(error); throw error; }
  });
  await page.locator(`input[name="pickupLocationSelection"][value="${newCenter.id}"]`).check();
  await page.waitForFunction(() => document.querySelector('input[name="expectedSubtotalRial"]')?.value === '');
  assert.equal(await submit.isDisabled(), true, 'Changing centers must block payment while its replacement quote is pending');
  assert.equal(await Promise.race([arrived, new Promise((_, reject) => setTimeout(() => reject(new Error('Pickup quote request timed out')), 30000).unref())]), 200);
  releasePending();
  await waitForAmount(page, 'expectedSubtotalRial', 2000000);
  await waitForAmount(page, 'expectedTotalRial', 2000000);
  assert((await page.getByRole('region', { name: 'قیمت کالاها برای روش تحویل انتخاب‌شده' }).innerText()).includes(newLot.code));
  assert.equal(await submit.isEnabled(), true);
  console.log('PASS: center-specific SKU price displayed and stale center quote cannot be submitted');

  await page.getByPlaceholder('کد تخفیف (مثال: AZDAST-VIP)').fill(couponCode);
  await page.getByRole('button', { name: 'اعمال کد', exact: true }).click();
  await waitForAmount(page, 'expectedTotalRial', 1800000);
  await page.locator('input[type="checkbox"]').first().check();
  await waitForAmount(page, 'expectedTotalRial', 1300000);
  console.log('PASS: coupon and loyalty discounts use the selected center subtotal');

  // An admin price change after the quote must abort before any order/hold/cart mutation.
  await sql`update skus set price_rial=2100000 where lot_id=${newLot.id} and pack_size_g=1000`;
  await submit.click();
  await page.getByRole('alert').filter({ hasText: 'مبلغ یا موجودی سفارش تغییر کرده' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/checkout');
  const [ledger] = await sql`
    select (select count(*)::int from orders where customer_id=${customerId}) as orders,
      (select count(*)::int from stock_reservations r join orders o on o.id=r.order_id where o.customer_id=${customerId}) as holds,
      (select sum(quantity)::int from cart_items where cart_id=${cart.id}) as packs
  `;
  assert.deepEqual(ledger, { orders: 0, holds: 0, packs: 1 });
  assert.deepEqual(errors, [], 'Browser JavaScript errors');
  console.log('PASS: changed price rejected before order, hold or cart mutation');
  console.log('=== ALL PICKUP PRICING BROWSER CHECKS PASSED ===');
} finally {
  releasePending();
  await browser?.close();
  if (varietyId) await sql`update varieties set is_published=false where id=${varietyId}`;
  if (centerIds.length) await sql`update pickup_locations set is_active=false where id in ${sql(centerIds)}`;
  await sql`update coupons set is_active=false where code=${couponCode}`;
  await sql.end();
}
