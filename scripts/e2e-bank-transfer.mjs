/**
 * Browser regression for database-backed transfer recipients and stale-bank
 * protection. Requires a seeded local production preview with dev OTP enabled,
 * DigiPay credentials absent, and the disposable irice_admin_preview database.
 * Synthetic card/IBAN values below are local test fixtures, never merchant data.
 *
 * BANK_TRANSFER_ALLOW_TEST_DATA=yes ADMIN_TOKEN=throwaway-... DATABASE_URL=...
 * BASE_URL=http://127.0.0.1:3000 node scripts/e2e-bank-transfer.mjs
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import postgres from 'postgres';

const site = new URL(process.env.BASE_URL ?? 'http://127.0.0.1:3000');
const database = new URL(process.env.DATABASE_URL ?? '');
const loopback = (host) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
assert(site.protocol === 'http:' && loopback(site.hostname), 'Only a local HTTP preview is allowed');
assert(loopback(database.hostname) && database.pathname === '/irice_admin_preview', 'Use only the disposable irice_admin_preview database');
assert(process.env.BANK_TRANSFER_ALLOW_TEST_DATA === 'yes', 'Set BANK_TRANSFER_ALLOW_TEST_DATA=yes to create local fixtures');
assert(process.env.ADMIN_TOKEN?.startsWith('throwaway-'), 'Use a throwaway local ADMIN_TOKEN');
const base = site.origin;
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const run = randomUUID().slice(0, 8);
const mobile = `0912${Math.floor(1000000 + Math.random() * 8999999)}`;
const holder = `حساب مصنوعی آزمایش محلی ${run}`;
const refreshedHolder = `صاحب حساب ویرایش‌شده ${run}`;
const fixtureCard = '6000000000000007';
const fixtureIban = 'IR220000000000000000000001';
const receiptCode = `LOCAL-${run}-1024`;
const errors = [];
let bankId;
let browser;
let admin;

async function api(path, method = 'GET', data, expected = 200) {
  const response = await admin.request.fetch(`${base}/api/admin/${path}`, {
    method, headers: { Origin: base, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    ...(data ? { data } : {}),
  });
  assert.equal(response.status(), expected, `${method} ${path}: ${await response.text()}`);
  return response.json();
}

async function customerLedger(customerId) {
  const [row] = await sql`
    select
      (select count(*)::int from orders where customer_id=${customerId}) as orders,
      (select count(*)::int from stock_reservations r join orders o on o.id=r.order_id where o.customer_id=${customerId}) as holds,
      (select coalesce(sum(ci.quantity),0)::int from cart_items ci join carts c on c.id=ci.cart_id where c.customer_id=${customerId}) as packs
  `;
  return row;
}

async function receiptModal(page) {
  await page.getByRole('button', { name: /ثبت اطلاعات فیش و نهایی‌سازی سفارش/ }).click();
  await page.getByRole('heading', { name: /ثبت فیش واریز کارت‌به‌کارت/ }).waitFor();
  assert((await page.getByRole('region', { name: 'مشخصات حساب واریز' }).last().innerText()).includes(fixtureIban));
  await page.getByPlaceholder('مثال: 94827103 یا 123456789').fill(receiptCode);
  await page.getByPlaceholder('مثال: 5821').fill('5821');
  await page.getByRole('button', { name: 'تأیید فیش و ثبت نهایی سفارش', exact: true }).click();
}

try {
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}) });
  admin = await browser.newContext();
  const adminPage = await admin.newPage();
  await adminPage.goto(`${base}/admin/console`);
  await adminPage.getByRole('tab', { name: 'توکن مدیریت فعلی' }).click();
  await adminPage.getByLabel(/^توکن مدیریت/).fill(process.env.ADMIN_TOKEN);
  await adminPage.getByRole('button', { name: 'ورود به پنل', exact: true }).click();
  await adminPage.getByRole('heading', { name: 'نمای کلی فروشگاه' }).waitFor();

  // Prove this server uses our disposable database before any admin API write.
  const sentinelId = randomUUID();
  await sql`insert into varieties (id,slug,name_fa,grain_type) values (${sentinelId},${`bank-preview-${run}`},${`bank-preview-${run}`},'long')`;
  try {
    assert.equal((await api(`varieties/${sentinelId}`)).data.nameFa, `bank-preview-${run}`, 'Preview server must read the guarded local database');
  } finally { await sql`delete from varieties where id=${sentinelId}`; }

  const [earlierBank] = await sql`select id from bank_accounts where is_active=true and deleted_at is null and sort_order <= -9999 limit 1`;
  assert(!earlierBank, 'Remove an earlier bank regression fixture before running again');
  const created = (await api('bank_accounts', 'POST', {
    bankName: `بانک مصنوعی پیش‌نمایش ${run}`, accountHolder: holder,
    cardNumber: fixtureCard, iban: fixtureIban,
    instructions: 'صرفاً آزمایش خودکار در پیش‌نمایش محلی؛ حساب واقعی فروشنده نیست.',
    isActive: true, sortOrder: -9999,
  }, 201)).data;
  bankId = created.id;

  const customer = await browser.newContext({ viewport: { width: 1100, height: 1500 } });
  const page = await customer.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/(trustseal\.enamad\.ir|fonts\.googleapis\.com|fonts\.gstatic\.com|cloudflareinsights\.com)/, (route) => route.abort());
  const [variety] = await sql`
    select distinct v.id,v.slug from varieties v join lots l on l.variety_id=v.id
    join skus s on s.lot_id=l.id
    where v.is_published=true and v.deleted_at is null and l.deleted_at is null
      and l.status='active' and l.quantity_on_hand_g >= 1000
      and s.pack_size_g=1000 and s.is_active=true and s.deleted_at is null
    order by v.slug limit 1
  `;
  assert(variety, 'Seed an active 1kg product in the local preview');
  await page.goto(`${base}/rice/${variety.slug}`, { waitUntil: 'networkidle' });
  const add = page.locator('form:has(input[name="packSizeG"][value="1000"])').first();
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'POST' && response.status() < 400),
    add.locator('button[type="submit"]').click(),
  ]);
  await page.goto(`${base}/checkout`, { waitUntil: 'networkidle' });
  await page.getByPlaceholder('۰۹۱۲۳۴۵۶۷۸۹').fill(mobile);
  await page.getByRole('button', { name: 'ادامه و دریافت کد تأیید', exact: true }).click();
  const code = page.locator('input[maxlength="5"]');
  await code.waitFor();
  await page.waitForFunction(() => /^\d{5}$/.test(document.querySelector('input[maxlength="5"]')?.value ?? ''));
  await page.getByRole('button', { name: 'ورود به حساب', exact: true }).click();
  await page.getByText('افزودن آدرس جدید').waitFor();
  await page.getByText('افزودن آدرس جدید').click();
  await page.getByPlaceholder('نام گیرنده').fill(`مشتری آزمایش محلی ${run}`);
  await page.getByPlaceholder('موبایل گیرنده (۰۹…)').fill(mobile);
  await page.getByPlaceholder('استان', { exact: true }).fill('گیلان');
  await page.getByPlaceholder('شهر', { exact: true }).fill('رشت');
  await page.getByPlaceholder('آدرس کامل').fill('نشانی ساختگی آزمایش خودکار، پلاک یک');
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'POST' && response.status() < 400),
    page.getByRole('button', { name: 'ذخیره آدرس', exact: true }).click(),
  ]);
  await page.getByRole('radio', { name: 'کارت‌به‌کارت و ثبت فیش', exact: true }).waitFor();
  assert(await page.getByRole('radio', { name: 'پرداخت با دیجی‌پی', exact: true }).isDisabled(), 'Unconfigured DigiPay must be disabled');
  await page.getByRole('radio', { name: 'کارت‌به‌کارت و ثبت فیش', exact: true }).check();
  const bankDetails = page.getByRole('region', { name: 'مشخصات حساب واریز' }).first();
  assert((await bankDetails.innerText()).includes(holder), 'Checkout must display the current database account holder');
  assert((await bankDetails.innerText()).replace(/\s/g, '').includes(fixtureCard), 'Checkout must display the database card');
  const [customerRow] = await sql`select id from customers where mobile=${mobile}`;
  assert(customerRow, 'Local OTP customer should exist');
  const before = await customerLedger(customerRow.id);
  assert.deepEqual(before, { orders: 0, holds: 0, packs: 1 });
  console.log('PASS: local OTP checkout, database bank details and disabled unconfigured DigiPay');

  // Simulate an admin changing recipient details after the buyer loaded checkout.
  await api(`bank_accounts/${bankId}`, 'PATCH', { accountHolder: refreshedHolder });
  await receiptModal(page);
  await page.getByRole('alert').filter({ hasText: 'اطلاعات حساب واریز تغییر کرده' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/checkout', 'Stale recipient must keep the shopper in checkout');
  assert.deepEqual(await customerLedger(customerRow.id), before, 'Stale bank submission must not create an order, reserve stock or consume the cart');
  console.log('PASS: stale account version rejected without order, reservation or cart mutations');

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: 'کارت‌به‌کارت و ثبت فیش', exact: true }).check();
  assert((await page.getByRole('region', { name: 'مشخصات حساب واریز' }).first().innerText()).includes(refreshedHolder));
  await receiptModal(page);
  await page.waitForURL(/\/orders\/[0-9a-f-]+/, { timeout: 15000 });
  await page.getByText('فیش واریزی کارت‌به‌کارت دریافت شد و در انتظار تأیید حسابداری است', { exact: true }).waitFor();
  assert(await page.getByText(fixtureCard, { exact: true }).isVisible(), 'Order should display the actual recipient snapshot');
  const orderId = new URL(page.url()).pathname.split('/').at(-1);
  const [payment] = await sql`
    select p.status,p.provider,p.bank_account_snapshot,p.receipt_tracking_code,o.status as order_status,o.paid_at
    from payments p join orders o on o.id=p.order_id where p.order_id=${orderId} and o.customer_id=${customerRow.id}
  `;
  assert.equal(payment.provider, 'card_to_card');
  assert.equal(payment.status, 'pending');
  assert.equal(payment.order_status, 'pending_payment');
  assert.equal(payment.paid_at, null);
  assert.equal(payment.receipt_tracking_code, receiptCode);
  assert.equal(payment.bank_account_snapshot.id, bankId);
  assert.equal(payment.bank_account_snapshot.cardNumber, fixtureCard);
  assert.equal(payment.bank_account_snapshot.accountHolder, refreshedHolder);
  assert.deepEqual(await customerLedger(customerRow.id), { orders: 1, holds: 1, packs: 0 });

  await api(`bank_accounts/${bankId}`, 'PATCH', { accountHolder: `تغییر پس از ثبت سفارش ${run}` });
  await page.reload({ waitUntil: 'networkidle' });
  assert(await page.getByText(`${created.bankName} — ${refreshedHolder}`, { exact: true }).isVisible(), 'Existing order must retain its original transfer recipient after an admin edit');
  assert.deepEqual(errors, [], 'Browser must have no uncaught JavaScript errors');
  console.log('PASS: pending transfer receipt, persisted immutable recipient snapshot and customer order display');
  console.log('=== ALL BANK TRANSFER BROWSER CHECKS PASSED ===');
} finally {
  // Keep the settled local order evidence, but never leave this synthetic
  // account enabled for a later manual checkout in the preview.
  if (bankId && admin) {
    try { await api(`bank_accounts/${bankId}`, 'PATCH', { isActive: false }); }
    catch (error) { console.error('Unable to disable local synthetic bank fixture:', error.message); }
  }
  await browser?.close();
  await sql.end();
}
