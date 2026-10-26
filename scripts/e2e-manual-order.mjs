/** Real admin UI regression; creates and removes only its own local preview fixtures. */
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import postgres from 'postgres';

const site = new URL(process.env.ADMIN_SMOKE_URL ?? 'http://localhost:3000');
const database = new URL(process.env.DATABASE_URL ?? '');
const local = (host) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
assert(local(site.hostname) && site.protocol === 'http:', 'Only local HTTP previews are permitted');
assert(local(database.hostname) && database.pathname === '/irice_admin_preview', 'Use irice_admin_preview only');
assert.equal(process.env.ADMIN_SMOKE_ALLOW_TEST_DATA, 'yes', 'Explicit local test-data flag required');
assert(process.env.ADMIN_TOKEN?.startsWith('throwaway-'), 'Use a throwaway local admin token');
const base = site.origin;
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.route(/trustseal\.enamad\.ir|google-analytics\.com|googletagmanager\.com/, (route) => route.abort());
const run = randomUUID().slice(0, 8);
const customerId = randomUUID(), varietyId = randomUUID(), lotId = randomUUID(), skuId = randomUUID();
const methodId = randomUUID(), zoneId = randomUUID(), digipayId = randomUUID();
const mobile = `09${randomInt(100000000, 999999999)}`;
const methodCode = `manual_${run}`, methodTitle = `ارسال آزمایشی ${run}`, province = `استان آزمایش ${run}`;
const productName = `برنج ثبت دستی ${run}`;

async function api(path, method = 'GET', data, expected = 200) {
  const response = await context.request.fetch(`${base}/api/admin/${path}`, {
    method, headers: { Origin: base }, ...(data === undefined ? {} : { data }),
  });
  assert.equal(response.status(), expected, `${method} ${path}: ${await response.text()}`);
  return response.json();
}

try {
  await page.goto(`${base}/admin/console`);
  await page.getByRole('tab', { name: 'توکن مدیریت فعلی' }).click();
  await page.getByLabel(/^توکن مدیریت/).fill(process.env.ADMIN_TOKEN);
  await page.getByRole('button', { name: 'ورود به پنل', exact: true }).click();
  await page.getByRole('heading', { name: 'نمای کلی فروشگاه' }).waitFor();
  await sql`insert into varieties(id,slug,name_fa,grain_type,is_published) values(${varietyId},${`manual-browser-${run}`},${productName},'long',true)`;
  assert.equal((await api(`varieties/${varietyId}`)).data.nameFa, productName, 'The running app must use this preview DB');
  await sql`insert into customers(id,mobile,display_name) values(${customerId},${mobile},'آزمایش محلی سفارش دستی')`;
  await sql`insert into lots(id,variety_id,code,origin_province,origin_city,harvest_year,grade,price_per_kg_rial,quantity_on_hand_g,status)
    values(${lotId},${varietyId},${`MANUAL-${run}`},'گیلان','رشت',1405,'momtaz',100000,50000,'active')`;
  await sql`insert into skus(id,lot_id,pack_size_g,price_rial,is_active) values(${skuId},${lotId},1000,100000,true)`;
  await sql`insert into shipping_methods(id,code,title_fa,subtitle_fa,badge_fa,estimated_days,sort_order)
    values(${methodId},${methodCode},${methodTitle},'فقط آزمایش محلی','آزمایشی','دو روز',-1000)`;
  await sql`insert into shipping_zones(id,code,label_fa,provinces_fa,base_fee_rial,per_kg_rial,sort_order)
    values(${zoneId},${`manual-zone-${run}`},${province},${province},70000,10000,-1000)`;

  await page.goto(`${base}/admin/console#/orders/create`);
  const customer = page.getByRole('combobox', { name: 'مشتری مربوطه' });
  await customer.fill(mobile);
  await page.getByRole('option', { name: mobile, exact: true }).click();
  await page.locator('input[name="shipRecipientName"]').fill('گیرنده آزمایشی محلی');
  await page.locator('input[name="shipRecipientMobile"]').fill(mobile);
  await page.locator('input[name="shipProvince"]').fill(province);
  await page.locator('input[name="shipCity"]').fill('شهر آزمایشی');
  await page.locator('textarea[name="shipLine1"]').fill('نشانی موقت آزمون مرورگر');
  await page.locator('input[name="shipPostalCode"]').fill('1234567890');
  await page.getByRole('combobox', { name: /^روش ارسال/ }).click();
  await page.getByRole('option', { name: methodTitle, exact: true }).click();
  const sku = page.getByRole('combobox', { name: 'بسته‌بندی موجود' });
  await sku.fill(productName);
  await page.getByRole('option', { name: new RegExp(productName) }).click();
  await page.locator('input[name="items.0.packs"]').fill('2');
  assert.equal(await page.getByLabel('مبلغ کل فاکتور (تومان)', { exact: true }).count(), 0, 'Manual totals must be server-owned');
  const createdResponse = page.waitForResponse((response) => response.url().endsWith('/api/admin/orders') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  const response = await createdResponse;
  assert.equal(response.status(), 201, await response.text());
  const order = (await response.json()).data;
  assert.equal(order.subtotalRial, 200000);
  assert.equal(order.shippingFeeRial, 90000);
  assert.equal(order.totalRial, 290000);
  assert.equal(order.totalWeightG, 2000);
  const lines = await sql`select * from order_lines where order_id=${order.id}`;
  const holds = await sql`select * from stock_reservations where order_id=${order.id}`;
  assert.equal(lines.length, 1);
  assert.equal(lines[0].packs, 2);
  assert.equal(Number(lines[0].line_total_rial), 200000);
  assert.equal(holds.length, 1);
  assert.equal(Number(holds[0].quantity_g), 2000);
  assert.equal(holds[0].status, 'active');
  console.log('PASS: actual manual-order UI creates priced lines and complete stock holds');

  // Inspect the reconciliation dialog without submitting any gateway request.
  await sql`insert into payments(id,order_id,provider,authority,status,amount_rial)
    values(${digipayId},${order.id},'digipay',${`dp_browser_${run}`},'pending',${order.totalRial})`;
  await page.goto(`${base}/admin/console#/payments/${digipayId}/show`);
  await page.getByRole('button', { name: 'استعلام مجدد از دیجی‌پی', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'تأیید و ثبت', exact: true });
  assert(await confirm.isDisabled(), 'Tracking code and actual type must both be supplied');
  await dialog.getByLabel('شماره پیگیری واقعی دیجی‌پی', { exact: true }).fill(`local-${run}`);
  assert(await confirm.isDisabled(), 'No default purchase type is permitted');
  await dialog.getByRole('combobox', { name: 'نوع پرداخت طبق گزارش دیجی‌پی' }).click();
  await page.getByRole('option', { name: 'کیف پول — WALLET (۱۱)', exact: true }).click();
  assert(await confirm.isEnabled());
  await dialog.getByRole('button', { name: 'انصراف', exact: true }).click();
  await sql`delete from payments where id=${digipayId}`;
  console.log('PASS: DigiPay dialog requires real tracking and explicit type; no gateway call made');

  const payment = (await api('payments', 'POST', { orderId: order.id, provider: 'card_to_card', amountRial: order.totalRial, refId: `LOCAL-RECEIPT-${run}` }, 201)).data;
  await api(`payments/${payment.id}/verify`, 'POST', {});
  assert.equal((await api(`orders/${order.id}`)).data.status, 'paid');
  await api(`orders/${order.id}/fulfill`, 'POST', {});
  assert.equal((await api(`orders/${order.id}`)).data.status, 'fulfilled');
  const [stock] = await sql`select quantity_on_hand_g,quantity_reserved_g from lots where id=${lotId}`;
  assert.equal(Number(stock.quantity_on_hand_g), 48000);
  assert.equal(Number(stock.quantity_reserved_g), 0);
  assert.deepEqual(errors, [], 'Browser must have no JavaScript errors');
  console.log('PASS: manual receipt verification consumes stock and enables dispatch');
} finally {
  // UUID-scoped cleanup only, including failures before the order ID is known.
  await sql`delete from admin_audit_logs where record_id in (
    select id::text from orders where customer_id=${customerId}
    union select p.id::text from payments p join orders o on o.id=p.order_id where o.customer_id=${customerId})`;
  await sql`delete from stock_movements where lot_id=${lotId}`;
  await sql`delete from stock_reservations where lot_id=${lotId}`;
  await sql`delete from loyalty_ledger where customer_id=${customerId}`;
  await sql`delete from customer_badges where customer_id=${customerId}`;
  await sql`delete from payments where order_id in (select id from orders where customer_id=${customerId})`;
  await sql`delete from orders where customer_id=${customerId}`;
  await sql`delete from customers where id=${customerId}`;
  await sql`delete from skus where lot_id=${lotId}`;
  await sql`delete from lots where id=${lotId}`;
  await sql`delete from varieties where id=${varietyId}`;
  await sql`delete from shipping_methods where id=${methodId}`;
  await sql`delete from shipping_zones where id=${zoneId}`;
  await context.close();
  await browser.close();
  await sql.end();
}
