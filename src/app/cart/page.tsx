import type { Metadata } from "next";
import { loadEnv } from "../../globals/config";
import { rial } from "../../globals/money";
import { freeShippingProgress } from "../../modules/shipping/rate";
import { Price, Weight } from "../../components/primitives";
import { getCartSummary, getCurrentCustomer } from "../lib/session";
import { removeCartItemAction, updateCartItemAction } from "../_actions/cart-actions";

export const metadata: Metadata = { title: "سبد خرید", robots: { index: false } };

export default async function CartPage() {
  const [{ lines, totals }, customer, env] = await Promise.all([
    getCartSummary(),
    getCurrentCustomer(),
    Promise.resolve(loadEnv()),
  ]);

  const progress = freeShippingProgress(totals.subtotalRial, rial(env.FREE_SHIPPING_THRESHOLD_RIAL));

  return (
    <div className="py-2">
      <div className="mb-6 flex items-baseline justify-between border-b border-line/70 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">سبد خرید شما</h1>
          <p className="mt-1 text-xs text-muted">
            اقلام انتخابی از شالیزارهای شمال، آماده بسته‌بندی و ارسال با شناسنامه محموله
          </p>
        </div>
        {lines.length > 0 && (
          <span className="text-xs font-medium text-muted">
            {totals.itemCount} بسته برنج در سبد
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
            {env.FREE_SHIPPING_THRESHOLD_RIAL > 0 && (
              <div className="rounded-2xl border border-line/70 bg-surface p-5 shadow-xs">
                {progress.isFree ? (
                  <p className="text-sm font-semibold text-success flex items-center gap-2">
                    <span>🎉</span>
                    <span>ارسال این سفارش رایگان است!</span>
                  </p>
                ) : (
                  <>
                    <p className="mb-2 text-xs font-medium text-ink">
                      <Price amountRial={progress.remainingRial} className="font-bold text-brand-strong" />{" "}
                      دیگر به سبد اضافه کنید تا ارسال رایگان شود
                    </p>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className="h-full rounded-full bg-brand transition-all duration-300"
                        style={{ width: `${progress.pct}%` }}
                      />
                    </div>
                  </>
                )}
              </div>
            )}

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
                        <p className="text-base font-bold text-ink">{line.varietyNameFa}</p>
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

                    <div className="flex items-center gap-4">
                      {/* Quantity Controller */}
                      <form action={updateCartItemAction} className="flex items-center gap-1.5">
                        <input type="hidden" name="itemId" value={line.itemId} />
                        <select
                          name="quantity"
                          defaultValue={line.quantity}
                          className="rounded-lg border border-line bg-surface-sunken px-2.5 py-1 text-xs font-semibold text-ink focus:border-brand focus:outline-none"
                        >
                          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                            <option key={n} value={n}>
                              {n} {line.packSizeG < 1000 ? "بسته" : "کیسه"}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="btn-press text-xs font-medium text-brand hover:underline">
                          ثبت
                        </button>
                      </form>

                      {/* Remove Button */}
                      <form action={removeCartItemAction}>
                        <input type="hidden" name="itemId" value={line.itemId} />
                        <button
                          type="submit"
                          className="btn-press flex h-7 w-7 items-center justify-center rounded-md border border-line/60 text-muted hover:border-danger hover:text-danger hover:bg-danger/5"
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
            <dl className="space-y-3 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted">تعداد کل بسته‌ها:</dt>
                <dd className="font-bold text-ink">{totals.itemCount} بسته</dd>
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

            <p className="mt-4 rounded-lg bg-surface-sunken p-2.5 text-[11px] text-muted leading-relaxed">
              🚚 هزینه و شیوه ارسال (پست، تیپاکس، باربری یا تحویل حضوری) در مرحله بعد متناسب با نشانی شما انتخاب می‌شود.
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
                <span>تکمیل سفارش و پرداخت</span>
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
