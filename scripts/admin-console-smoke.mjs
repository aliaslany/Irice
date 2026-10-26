/**
 * Browser regression checks using disposable local data only.
 * Start a production build on localhost with SITE_URL matching ADMIN_SMOKE_URL.
 * This script deliberately refuses public hosts and non-preview databases.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import postgres from 'postgres';

const site = new URL(process.env.ADMIN_SMOKE_URL ?? 'http://localhost:3000');
const database = new URL(process.env.DATABASE_URL ?? '');
const loopback = (hostname) => ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
assert(loopback(site.hostname) && site.protocol === 'http:', 'Only a local HTTP preview is allowed');
assert(loopback(database.hostname) && database.pathname === '/irice_admin_preview', 'Use the disposable irice_admin_preview database only');
assert(process.env.ADMIN_SMOKE_ALLOW_TEST_DATA === 'yes', 'Set ADMIN_SMOKE_ALLOW_TEST_DATA=yes to create local fixtures');
const token = process.env.ADMIN_TOKEN;
assert(token?.startsWith('throwaway-'), 'Use a throwaway local ADMIN_TOKEN');
const base = site.origin;
const run = randomUUID().slice(0, 8);
const password = `throwaway-password-${run}`;
const screenshots = process.env.ADMIN_SMOKE_SCREENSHOT_DIR ?? '/workspace';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const browser = await chromium.launch({ headless: true });
const failures = [];
const contexts = [];

async function pageFor(viewport = { width: 1440, height: 1050 }) {
  const context = await browser.newContext({ viewport });
  contexts.push(context);
  const page = await context.newPage();
  page.on('pageerror', (error) => failures.push(error.message));
  return { context, page };
}

async function api(context, path, method = 'GET', data, expected = 200) {
  const response = await context.request.fetch(`${base}/api/admin/${path}`, {
    method, ...(data === undefined ? {} : { data }),
    headers: { Origin: base, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
  });
  assert.equal(response.status(), expected, `${method} ${path}: ${await response.text()}`);
  return response.json();
}

async function login(page, credentials) {
  await page.goto(`${base}/admin/console`);
  if (credentials.token) {
    await page.getByRole('tab', { name: 'توکن مدیریت فعلی' }).click();
    await page.getByLabel(/^توکن مدیریت/).fill(credentials.token);
  } else {
    await page.getByLabel(/^ایمیل/).fill(credentials.email);
    await page.getByLabel(/^رمز عبور/).fill(credentials.password);
  }
  await page.getByRole('button', { name: 'ورود به پنل', exact: true }).click();
  await page.getByRole('heading', { name: 'نمای کلی فروشگاه' }).waitFor();
}

async function navigate(page, path, readyText) {
  await page.goto(`${base}/admin/console#/${path}`);
  if (readyText) await page.getByText(readyText, { exact: true }).first().waitFor();
  assert(!/ra\.(?:action|page|navigation|message)\./.test(await page.locator('body').innerText()), 'A translation key was displayed');
}

try {
  const desktop = await pageFor();
  await api(desktop.context, 'session', 'GET', undefined, 401);
  await login(desktop.page, { token });
  assert.equal((await api(desktop.context, 'session')).data.role, 'admin');
  assert(desktop.page.url().includes('/admin/console#'), 'React-admin should use hash navigation');
  await desktop.page.getByText('حساب‌های مدیران', { exact: true }).waitFor();
  // Prove that this running app reads our disposable database before any API writes.
  const sentinelId = randomUUID();
  await sql`insert into varieties (id,slug,name_fa,grain_type) values (${sentinelId},${`smoke-sentinel-${run}`},${`sentinel-${run}`},'long')`;
  try {
    assert.equal((await api(desktop.context, `varieties/${sentinelId}`)).data.nameFa, `sentinel-${run}`, 'Preview app must use this disposable database');
  } finally {
    await sql`delete from varieties where id=${sentinelId}`;
  }
  console.log('PASS: UI bootstrap login and preview database binding');

  // Create and edit a real product through the UI, including a PNG upload.
  await navigate(desktop.page, 'varieties/create');
  const originalName = `برنج آزمایشی پنل ${run}`;
  const editedName = `برنج آزمایشی ویرایش‌شده ${run}`;
  const slug = `admin-smoke-${run}`;
  await desktop.page.getByLabel(/^نام فارسی/).fill(originalName);
  await desktop.page.getByLabel(/^نشانی محصول/).fill(slug);
  await desktop.page.getByLabel('خلاصه معرفی', { exact: true }).fill('فقط برای آزمایش محلی پنل مدیریت');
  await desktop.page.getByLabel('توضیحات کامل', { exact: true }).fill('این محصول آزمایشی روی دیتابیس موقت ساخته شده است.');
  await desktop.page.getByLabel('انتشار در سایت', { exact: true }).check();
  const uploadResponse = desktop.page.waitForResponse((response) => response.url().endsWith('/api/admin/images') && response.request().method() === 'POST');
  await desktop.page.locator('input[type="file"]').setInputFiles({
    name: 'smoke.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6V0kAAAAASUVORK5CYII=', 'base64'),
  });
  const upload = await uploadResponse;
  assert.equal(upload.status(), 201, 'PNG upload should succeed');
  const imageUrl = (await upload.json()).data.fileUrl;
  await desktop.page.getByLabel('نشانی تصویر اصلی', { exact: true }).waitFor();
  await desktop.page.waitForFunction((expected) => document.querySelector('input[name="heroImageUrl"]')?.value === expected, imageUrl);
  const createResponse = desktop.page.waitForResponse((response) => response.url().endsWith('/api/admin/varieties') && response.request().method() === 'POST');
  await desktop.page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  const created = await createResponse;
  assert.equal(created.status(), 201, 'Product creation should succeed');
  const variety = (await created.json()).data;
  await navigate(desktop.page, `varieties/${variety.id}`);
  await desktop.page.getByLabel(/^نام فارسی/).fill(editedName);
  const editResponse = desktop.page.waitForResponse((response) => response.url().endsWith(`/api/admin/varieties/${variety.id}`) && response.request().method() === 'PATCH');
  await desktop.page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  assert.equal((await editResponse).status(), 200, 'Product edit should succeed');
  assert.equal((await api(desktop.context, `varieties/${variety.id}`)).data.nameFa, editedName);

  const publicPage = await desktop.context.newPage();
  publicPage.on('pageerror', (error) => failures.push(error.message));
  await publicPage.goto(`${base}/rice/${slug}`);
  await publicPage.getByRole('heading', { name: editedName, exact: true }).waitFor();
  const publicImage = publicPage.getByRole('img', { name: editedName }).first();
  await publicImage.waitFor();
  assert.equal(await publicImage.getAttribute('src'), imageUrl);
  assert(await publicImage.evaluate((image) => image.complete && image.naturalWidth > 0), 'Uploaded image should render publicly');
  await publicPage.close();
  console.log('PASS: UI product create/edit, PNG upload and public image');

  // Reproduce the reported package/edit mismatch through actual admin forms.
  const lot = (await api(desktop.context, 'lots', 'POST', {
    varietyId: variety.id, code: `SMOKE-${run}`, originProvince: 'گیلان', originCity: 'رشت',
    harvestYear: 1405, cropCycle: 'first', grade: 'momtaz', pricePerKgRial: 5000000,
    quantityOnHandG: 200000, status: 'active',
  }, 201)).data;
  const priorPack = (await api(desktop.context, 'packaging_options?perPage=100')).data.find((pack) => pack.weightG === 1500);
  if (!priorPack) await api(desktop.context, 'packaging_options', 'POST', {
    nameFa: 'بسته یک و نیم کیلویی آزمایش محلی', weightG: 1500, defaultPackagingFeeRial: 100000, isActive: true,
  }, 201);
  const lotSkusQuery = new URLSearchParams({ filter: JSON.stringify({ lotId: lot.id }), perPage: "100" });
  const lotSkus = (await api(desktop.context, `skus?${lotSkusQuery}`)).data;
  assert(lotSkus.some((item) => item.packSizeG === 1500), 'A new template should create the missing lot SKU');
  const editedSku = lotSkus.find((item) => item.packSizeG === 1000);
  assert(editedSku, 'Seeded packaging template should create a 1kg SKU');
  await navigate(desktop.page, `skus/${editedSku.id}`);
  await desktop.page.getByLabel(/^قیمت بسته/).fill('۶۱۸٬۰۰۰');
  const skuSave = desktop.page.waitForResponse((response) => response.url().endsWith(`/api/admin/skus/${editedSku.id}`) && response.request().method() === 'PATCH');
  await desktop.page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  assert.equal((await skuSave).status(), 200, 'Enriched SKU form should save without joined-field validation errors');
  assert.equal((await api(desktop.context, `skus/${editedSku.id}`)).data.priceRial, 6180000, 'Persian toman input should persist exact integer rial');
  const tipax = (await api(desktop.context, 'shipping_methods?perPage=100')).data.find((method) => method.code === 'tipax');
  await navigate(desktop.page, `shipping_methods/${tipax.id}`);
  await desktop.page.getByLabel('هزینه پایه اضافه (تومان)', { exact: true }).fill('۰');
  await desktop.page.getByLabel('هزینه هر کیلوگرم اضافه (تومان)', { exact: true }).fill('۰');
  const methodSave = desktop.page.waitForResponse((response) => response.url().endsWith(`/api/admin/shipping_methods/${tipax.id}`) && response.request().method() === 'PATCH');
  await desktop.page.getByRole('button', { name: 'ذخیره', exact: true }).click();
  assert.equal((await methodSave).status(), 200, 'Shipping settings form should save its current record');
  const method = (await api(desktop.context, `shipping_methods/${tipax.id}`)).data;
  assert.equal(method.extraBaseFeeRial, 0);
  assert.equal(method.extraPerKgRial, 0);
  console.log('PASS: missing packaging synchronization, enriched SKU edit, Persian money and zero shipping fees');

  // Named accounts are created through the authenticated API, never SQL.
  const accounts = {};
  for (const role of ['admin', 'content', 'orders', 'finance']) {
    const email = `${role}-${run}@example.test`;
    const account = (await api(desktop.context, 'users', 'POST', {
      email, name: `آزمایش ${role}`, password, role, isActive: true,
    }, 201)).data;
    accounts[role] = { ...account, password };
  }

  // Exercise empty financial tables before adding disposable fixtures.
  const emptyQuery = new URLSearchParams({ filter: JSON.stringify({ q: `absent-${run}` }) });
  await navigate(desktop.page, `orders?${emptyQuery}`);
  await desktop.page.getByText(/هنوز موردی|موردی پیدا نشد/).first().waitFor();
  await navigate(desktop.page, `payments?${emptyQuery}`);
  await desktop.page.getByText(/هنوز موردی|موردی پیدا نشد/).first().waitFor();
  const customerId = randomUUID();
  const orderId = randomUUID();
  const paymentId = randomUUID();
  const orderNumber = `IR-S${run.toUpperCase()}`;
  await sql`insert into customers (id,mobile,display_name) values (${customerId}, ${`091${String(Date.now()).slice(-8)}`}, null)`;
  await sql`insert into orders (id,order_number,customer_id,ship_recipient_name,ship_recipient_mobile,ship_province,ship_city,ship_line1,status,subtotal_rial,shipping_fee_rial,total_rial,total_weight_g,paid_at)
    values (${orderId},${orderNumber},${customerId},'مشتری آزمایشی','09120000000','گیلان','رشت','آدرس آزمایشی محلی','paid',12000000,0,12000000,5000,now())`;
  await sql`insert into payments (id,order_id,provider,authority,status,amount_rial,ref_id) values (${paymentId},${orderId},'fake',${`smoke-${run}`},'paid',12000000,null)`;
  await navigate(desktop.page, 'orders?filter=%7B%7D', orderNumber);
  await navigate(desktop.page, `orders/${orderId}/show`, 'سفارش و اقلام');
  await desktop.page.getByRole('tab', { name: 'گیرنده و نشانی', exact: true }).click();
  await desktop.page.getByText('نام گیرنده', { exact: true }).waitFor();
  await navigate(desktop.page, 'payments?filter=%7B%7D', orderNumber);
  await navigate(desktop.page, `payments/${paymentId}/show`, 'شماره مرجع پرداخت');
  await api(desktop.context, `payments/${paymentId}/verify`, 'POST', {}, 409); // No external gateway request.
  console.log('PASS: empty/data financial lists and null-field detail views');

  for (const role of ['admin', 'content', 'orders', 'finance']) {
    const actor = await pageFor();
    await login(actor.page, accounts[role]);
    assert.equal((await api(actor.context, 'session')).data.role, role);
    if (role === 'content') {
      assert.equal(await actor.page.getByText('تراکنش‌ها', { exact: true }).count(), 0);
      await api(actor.context, 'payments', 'GET', undefined, 403);
      await api(actor.context, 'orders', 'GET', undefined, 403);
      await api(actor.context, 'users', 'POST', { ...accounts.finance, email: `forbidden-${run}@example.test` }, 403);
      await api(actor.context, `payments/${paymentId}/verify`, 'POST', {}, 403);
    } else if (role === 'finance') {
      await api(actor.context, 'payments');
      await api(actor.context, 'users', 'GET', undefined, 403);
      await api(actor.context, `orders/${orderId}/fulfill`, 'POST', {}, 403);
      assert.equal(await actor.page.getByText('حساب‌های مدیران', { exact: true }).count(), 0);
    } else if (role === 'orders') {
      await api(actor.context, 'orders');
      await api(actor.context, 'payments', 'GET', undefined, 403);
      await api(actor.context, `payments/${paymentId}/verify`, 'POST', {}, 403);
    }
    if (role === 'content') {
      await api(desktop.context, `users/${accounts.content.id}`, 'PATCH', { isActive: false });
      await api(actor.context, 'session', 'GET', undefined, 401);
    }
    await actor.context.close();
    console.log(`PASS: ${role} login and permissions`);
  }

  await navigate(desktop.page, '', 'نمای کلی فروشگاه');
  await desktop.page.getByText('سفارش‌های منتظر تکمیل', { exact: true }).waitFor();
  assert.equal(await desktop.page.locator('body').evaluate((body) => getComputedStyle(body).direction), 'rtl');
  await desktop.page.screenshot({ path: resolve(screenshots, 'irice-admin-preview.png'), fullPage: true });
  const mobile = await pageFor({ width: 390, height: 844 });
  await login(mobile.page, accounts.admin);
  await navigate(mobile.page, 'orders', orderNumber);
  assert(await mobile.page.locator('body').evaluate((body) => body.scrollWidth <= innerWidth + 1), 'Mobile order cards should fit the viewport');
  await mobile.page.screenshot({ path: resolve(screenshots, 'irice-admin-mobile.png'), fullPage: true });
  await navigate(mobile.page, 'returns');
  await mobile.page.getByText(/هنوز موردی|موردی پیدا نشد/).first().waitFor();
  assert.deepEqual(failures, [], 'Browser JavaScript errors');
  console.log('PASS: bootstrap/named login, product create/edit/PNG/public image, empty/data orders/payments, null fields, roles/API denials, session revocation, hash routing, RTL and mobile.');
  console.log(`Screenshots: ${resolve(screenshots, 'irice-admin-preview.png')}, ${resolve(screenshots, 'irice-admin-mobile.png')}`);
} finally {
  await Promise.all(contexts.map((context) => context.close().catch(() => {})));
  await browser.close();
  await sql.end();
}
