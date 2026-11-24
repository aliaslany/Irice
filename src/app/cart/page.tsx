import type { Metadata } from "next";
import { Price, Weight } from "../../components/primitives";
import { AnalyticsTracker } from "../../components/AnalyticsTracker";
import { getCartSummary, getCurrentCustomer } from "../lib/session";
import { removeCartItemAction } from "../_actions/cart-actions";
import { PaymentVerificationNotice } from "../../components/PaymentVerificationNotice";
import { loadEnv } from "../../globals/config";
import { rial } from "../../globals/money";
import { toPersianDigits } from "../../globals/digits";
import { freeShippingProgress } from "../../modules/shipping/rate";
import { getActiveShippingMethods, resolveEffectiveFreeShippingThresholdRial } from "../../modules/shipping/queries";
import { pointsForOrder, POINTS_REDEEM_RIAL_PER_POINT } from "../../modules/loyalty/points";
import { getStorePaymentSettings } from "../../modules/settings/store-settings";
import { CartQuantityControl } from "./CartQuantityControl";

export const metadata: Metadata = { title: "سبد خرید", robots: { index: false } };

export default async function CartPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { payment } = await searchParams;
  const env = loadEnv();
  const [{ lines, totals }, customer, shippingMethods, paymentSettings] = await Promise.all([
    getCartSummary(),
    getCurrentCustomer(),
    getActiveShippingMethods(),
    getStorePaymentSettings(),
  ]);

  const freeThresholdRial = resolveEffectiveFreeShippingThresholdRial(
    shippingMethods,
    rial(env.FREE_SHIPPING_THRESHOLD_RIAL),
  );
  const freeProgress = freeThresholdRial > 0 ? freeShippingProgress(totals.subtotalRial, freeThresholdRial) : null;
  const pointsEarned = pointsForOrder(totals.subtotalRial);
  const pointsRewardRial = rial(pointsEarned * POINTS_REDEEM_RIAL_PER_POINT);

  const installments = paymentSettings.installments;
  const installmentEligible =
    installments.enabled &&
    totals.subtotalRial > 0 &&
    (installments.minAmountRial == null || totals.subtotalRial >= installments.minAmountRial) &&
    (installments.maxAmountRial == null || totals.subtotalRial <= installments.maxAmountRial);
  const quarterlyRial = installmentEligible ? rial(Math.ceil(totals.subtotalRial / 4)) : null;

  const gaItems = lines.map((line) => ({
    item_id: line.varietySlug || line.varietyId,
    item_name: line.varietyNameFa,
    item_category: "برنج ایرانی",
    item_variant: `${line.packSizeG}g`,
    price: line.unitPriceRial,
    quantity: line.quantity,
  }));

  return (
    <div className="py-2">
      {lines.length > 0 && (
        <AnalyticsTracker type="view_cart" items={gaItems} totalRial={totals.subtotalRial} />
      )}
      {payment === "verification_failed" && <PaymentVerificationNotice />}
      <div className="mb-6 flex items-baseline justify-between border-b border-line/70 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">سبد خرید شما</h1>
          <p className="mt-1 text-xs text-muted">
            اقلام انتخابی از شالیزارهای شمال، آماده بسته‌بندی و ارسال با شناسنامه محموله
          </p>
        </div>
        {lines.length > 0 && (
          <span className="text-xs font-medium text-muted">
            {toPersianDigits(String(totals.itemCount))} بسته برنج در سبد
          </span>
        )}
      </div>

      {lines.length === 0 ? (
        <div className="rounded-2xl border border-line/70 bg-surface p-12 text-center shadow-[var(--shadow-card)]">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface-sunken text-3xl text-muted">
            🛒
          </div>
          <p className="text-base font-semibold text-ink">سبد خرید شما در حال حاضر خالی است.</p>
          <p className="mt-1.5 text-xs text-muted max-w-md mx-auto">
            انواع برنج طارم، هاشمی، دمسیاه و کشت دوم را در کاتالوگ فروشگاه با شناسنامه کامل مشاهده کنید.
          </p>
          <a
            href="/"
            className="btn-press mt-6 inline-flex items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-brand-strong"
          >
            <span>مشاهده کاتالوگ ارقام برنج</span>
            <span>←</span>
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <ul className="space-y-3">
              {lines.map((line) => (
                <li
                  key={line.itemId}
                  className={`rounded-2xl border bg-surface p-5 shadow-[var(--shadow-card)] transition-all ${
                    line.isAvailable ? "border-line/70 hover:border-line" : "border-danger/80 bg-danger/5"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface-sunken text-2xl text-brand">
                        🌾
                      </div>
                      <div>
                        <a href={`/rice/${line.varietySlug}`} className="text-base font-bold text-ink hover:text-brand">
                          {line.varietyNameFa}
                        </a>
                        <p className="text-xs text-muted mt-0.5">
                          {line.packSizeG < 1000 ? (
                            <span className="font-semibold text-accent">
                              بسته نمونه آزمایشی پخت (<Weight valueG={line.packSizeG} />)
                            </span>
                          ) : (
                            <span>کیسه <Weight valueG={line.packSizeG} /></span>
                          )}
                        </p>
                        {!line.isAvailable && (
                          <p className="mt-1 text-xs font-semibold text-danger">این تعداد در حال حاضر در انبار موجود نیست.</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <CartQuantityControl
                        itemId={line.itemId}
                        quantity={line.quantity}
                        unitLabel={line.packSizeG < 1000 ? "بسته" : "کیسه"}
                      />

                      {/* Remove Button */}
                      <form action={removeCartItemAction}>
                        <input type="hidden" name="itemId" value={line.itemId} />
                        <button
                          type="submit"
                          className="btn-press flex h-8 w-8 items-center justify-center rounded-lg border border-line/60 text-muted hover:border-danger hover:text-danger hover:bg-danger/5"
                          title="حذف از سبد"
                        >
                          ✕
                        </button>
                      </form>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-line/50 pt-3 flex items-center justify-between text-xs">
                    <span className="text-muted">مبلغ کل این ردیف:</span>
                    <Price amountRial={line.lineTotalRial} className="text-base font-extrabold text-brand-strong" />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <aside className="h-fit rounded-2xl border border-line/70 bg-surface p-6 shadow-[var(--shadow-card)]">
            <h2 className="mb-4 text-base font-bold text-ink border-b border-line/60 pb-3">
              خلاصه صورت‌حساب
            </h2>

            {freeProgress && (
              <div className={`mb-4 rounded-xl border p-3 text-xs ${
                freeProgress.isFree
                  ? "border-emerald-300 bg-emerald-50/70 text-emerald-900"
                  : "border-accent/40 bg-accent/5 text-ink"
              }`}>
                <div className="flex items-center justify-between font-bold mb-1.5">
                  <span>
                    {freeProgress.isFree ? "🎉 تبریک! سفارش شما مشمول ارسال رایگان شد" : "🚚 تا ارسال رایگان:"}
                  </span>
                  {!freeProgress.isFree && (
                    <Price amountRial={freeProgress.remainingRial} className="text-brand-strong font-extrabold" />
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      freeProgress.isFree ? "bg-emerald-600" : "bg-accent"
                    }`}
                    style={{ width: `${freeProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            <dl className="space-y-3 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted">تعداد کل بسته‌ها:</dt>
                <dd className="font-bold text-ink">{toPersianDigits(String(totals.itemCount))} بسته</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">وزن کل بار سفارش:</dt>
                <dd className="font-bold text-ink">
                  <Weight valueG={totals.totalWeightG} />
                </dd>
              </div>
              <div className="flex justify-between border-t border-line/60 pt-3 text-sm">
                <dt className="font-bold text-ink">مبلغ خالص محصولات:</dt>
                <dd>
                  <Price amountRial={totals.subtotalRial} className="font-extrabold text-brand-strong text-base" />
                </dd>
              </div>
            </dl>

            {quarterlyRial !== null && (
              <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 text-[11px] font-medium text-sky-900">
                💳 امکان پرداخت اقساطی: <strong>۴ قسط ماهانه <Price amountRial={quarterlyRial} /></strong> (بدون ضامن)
              </div>
            )}

            {pointsEarned > 0 && (
              <div className="mt-3 rounded-xl border border-brand/20 bg-brand/5 p-2.5 text-[11px] text-brand-strong">
                🌾 با نهایی کردن این خرید، <strong>{toPersianDigits(String(pointsEarned))} امتیاز از دست</strong>{" "}
                (معادل <Price amountRial={pointsRewardRial} /> تخفیف برای سفارش بعدی) دریافت می‌کنید.
              </div>
            )}

            <p className="mt-4 rounded-lg bg-surface-sunken p-2.5 text-[11px] text-muted leading-relaxed">
              🚚 روش‌های تحویل، هزینه ارسال و تحویل حضوری انبار در مرحله بعد بر اساس نشانی شما انتخاب می‌شود.
            </p>

            {totals.hasUnavailableLine ? (
              <p className="mt-4 rounded-xl bg-danger/10 p-3 text-xs font-semibold text-danger text-center">
                برای ادامه فرآیند، موارد ناموجود را از سبد حذف کنید.
              </p>
            ) : (
              <a
                href="/checkout"
                className="btn-press mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-center text-sm font-bold text-white shadow-xs transition hover:bg-brand-strong"
              >
                <span>ادامه فرآیند خرید</span>
                <span>←</span>
              </a>
            )}

            {!customer && (
              <p className="mt-3 text-center text-[11px] text-muted">
                در مرحله بعد با شماره موبایل و پیامک تأیید وارد می‌شوید.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
