import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "../../db/client";
import { addresses } from "../../db/schema/index";
import { loadEnv } from "../../globals/config";
import { rial } from "../../globals/money";
import { DomainError } from "../../globals/errors";
import { maxRedeemablePoints, redemptionValueRial } from "../../modules/loyalty/points";
import type { ShippingQuote } from "../../modules/shipping/rate";
import {
  getActiveShippingMethods,
  getActiveShippingZones,
  matchZoneForProvince,
  calculateDynamicShippingQuote,
} from "../../modules/shipping/queries";
import { Weight } from "../../components/primitives";
import { getCartSummary, getCurrentCustomer } from "../lib/session";
import { addAddressAction } from "../_actions/identity-actions";
import { getActivePickupLocations } from "../../modules/catalog/queries";
import { getActiveBankAccount } from "../../modules/payments/bank-accounts";
import { isDigipayConfigured, digipaySupportsInstallments } from "../../modules/payments";
import { getStorePaymentSettings } from "../../modules/settings/store-settings";
import { CheckoutForm } from "./CheckoutForm";
import { OtpLogin } from "./OtpLogin";
import { PaymentVerificationNotice } from "../../components/PaymentVerificationNotice";

export const metadata: Metadata = { title: "تسویه‌حساب", robots: { index: false } };

/**
 * A void-returning wrapper: `addAddressAction` returns an ActionResult for
 * callers that want the error message, but a plain progressively-enhanced
 * `<form action={...}>` (no client JS reading the result) is typed to expect
 * void — this page doesn't currently surface a validation error from this
 * particular form, so the wrapper is the honest way to satisfy that shape
 * rather than casting it away.
 */
async function addAddressFormAction(formData: FormData): Promise<void> {
  "use server";
  await addAddressAction(formData);
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { payment } = await searchParams;
  const { cartId, lines, totals } = await getCartSummary();
  if (!cartId || lines.length === 0) redirect(payment === "verification_failed" ? "/cart?payment=verification_failed" : "/cart");
  if (totals.hasUnavailableLine) redirect("/cart");

  const customer = await getCurrentCustomer();

  if (!customer) {
    return (
      <div className="mx-auto max-w-md">
        {payment === "verification_failed" && <PaymentVerificationNotice />}
        <h1 className="mb-6 text-2xl font-bold">تسویه‌حساب</h1>
        <OtpLogin isDev={loadEnv().ALLOW_DEV_OTP_PEEK} />
      </div>
    );
  }

  const env = loadEnv();
  const [customerAddresses, pickupLocations, activeShippingMethods, activeShippingZones, bankAccount, paymentSettings] = await Promise.all([
    db.select().from(addresses).where(eq(addresses.customerId, customer.id)),
    getActivePickupLocations(),
    getActiveShippingMethods(),
    getActiveShippingZones(),
    getActiveBankAccount(),
    getStorePaymentSettings(),
  ]);
  const defaultAddress = customerAddresses.find((a) => a.isDefault) ?? customerAddresses[0];

  const maxPoints = maxRedeemablePoints(totals.subtotalRial, customer.pointsBalanceCache);
  const maxDiscountRial = redemptionValueRial(maxPoints);

  const initialMethod = activeShippingMethods.find((method) => method.code !== "in_person");
  let initialShipping: ShippingQuote | null = null;
  if (defaultAddress && initialMethod) {
    try {
      const initialZone = matchZoneForProvince(defaultAddress.province, activeShippingZones);
      initialShipping = calculateDynamicShippingQuote({
        totalWeightG: totals.totalWeightG,
        zone: initialZone,
        method: initialMethod,
        subtotalRial: totals.subtotalRial,
        globalFreeShippingThresholdRial: rial(env.FREE_SHIPPING_THRESHOLD_RIAL),
      });
    } catch (error) {
      if (!(error instanceof DomainError && error.code === "VALIDATION")) throw error;
      // An uncovered address can still be changed or replaced by pickup.
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {payment === "verification_failed" && <PaymentVerificationNotice />}
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">تسویه‌حساب و ثبت نهایی</h1>

        <section className="rounded-2xl border border-line/70 bg-surface p-6 shadow-[var(--shadow-card)]">
          <h2 className="mb-3 font-bold text-base text-ink border-b border-line/60 pb-2">اقلام سفارش شما</h2>
          <ul className="divide-y divide-line/60">
            {lines.map((line) => (
              <li key={line.itemId} className="flex items-center justify-between py-3 text-sm">
                <span className="font-medium text-ink">
                  {line.varietyNameFa} — <span className="text-muted"><Weight valueG={line.packSizeG} /> × {line.quantity} کیسه</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-muted">قیمت و موجودی محموله‌ها بر اساس روش ارسال یا مرکز تحویل انتخاب‌شده، در بخش «مجموع و پرداخت نهایی» نمایش داده می‌شود.</p>
        </section>

        <section className="rounded-2xl border border-line/70 bg-surface p-6 shadow-[var(--shadow-card)]">
          <details className="group">
            <summary className="cursor-pointer font-bold text-sm text-brand hover:text-brand-strong select-none flex items-center justify-between">
              <span>+ افزودن آدرس جدید</span>
              <span className="text-xs text-muted group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <form action={addAddressFormAction} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 pt-3 border-t border-line/60">
              <input name="recipientName" placeholder="نام گیرنده" required className="rounded-xl border border-line bg-surface-sunken/60 px-3.5 py-2 text-xs focus:bg-surface focus:border-brand focus:outline-none" />
              <input
                name="recipientMobile"
                placeholder="موبایل گیرنده (۰۹…)"
                required
                dir="ltr"
                className="ltr-run rounded-xl border border-line bg-surface-sunken/60 px-3.5 py-2 text-xs focus:bg-surface focus:border-brand focus:outline-none"
              />
              <input name="province" placeholder="استان" required className="rounded-xl border border-line bg-surface-sunken/60 px-3.5 py-2 text-xs focus:bg-surface focus:border-brand focus:outline-none" />
              <input name="city" placeholder="شهر" required className="rounded-xl border border-line bg-surface-sunken/60 px-3.5 py-2 text-xs focus:bg-surface focus:border-brand focus:outline-none" />
              <input
                name="line1"
                placeholder="آدرس کامل"
                required
                className="sm:col-span-2 rounded-xl border border-line bg-surface-sunken/60 px-3.5 py-2 text-xs focus:bg-surface focus:border-brand focus:outline-none"
              />
              <input name="postalCode" placeholder="کد پستی (اختیاری)" className="rounded-xl border border-line bg-surface-sunken/60 px-3.5 py-2 text-xs focus:bg-surface focus:border-brand focus:outline-none" />
              <button type="submit" className="btn-press rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-brand-strong sm:col-span-2">
                ذخیره آدرس
              </button>
            </form>
          </details>
        </section>
      </div>

      {/* The interactive half — address choice, points, live total, submit —
          is one client component so picking an address can update the
          shipping quote without a full page round trip. */}
      <div className="space-y-6">
        <CheckoutForm
          cartId={cartId}
          addresses={customerAddresses.map((a) => ({
            id: a.id,
            recipientName: a.recipientName,
            province: a.province,
            city: a.city,
            line1: a.line1,
          }))}
          defaultAddressId={defaultAddress?.id}
          maxPoints={maxPoints}
          maxDiscountRial={maxDiscountRial}
          subtotalRial={totals.subtotalRial}
          totalWeightG={totals.totalWeightG}
          initialShipping={initialShipping ? { feeRial: initialShipping.feeRial, isFree: initialShipping.isFree, isFreight: initialShipping.isFreight } : null}
          pickupLocations={pickupLocations}
          availableShippingMethods={activeShippingMethods}
          bankAccount={bankAccount}
          digipayAvailable={isDigipayConfigured()}
          digipayInstallmentsAvailable={digipaySupportsInstallments()}
          paymentSettings={paymentSettings}
        />
      </div>
    </div>
  );
}
