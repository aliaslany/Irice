"use client";

import { useState, useTransition } from "react";
import { Price } from "../../../components/primitives";
import { retryPaymentAction } from "../../_actions/checkout-actions";

export function RetryPaymentButton({
  orderId,
  amountRial,
}: {
  orderId: string;
  amountRial: number;
}) {
  const [isPending, startTransition] = useTransition();
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRetry(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending || isRedirecting) return;
    setError(null);
    setIsRedirecting(true);
    const formData = new FormData();
    formData.set("orderId", orderId);
    startTransition(async () => {
      try {
        const result = await retryPaymentAction(formData);
        if (result && !result.ok) {
          setError(result.error ?? "ارتباط با درگاه برقرار نشد. دوباره تلاش کنید.");
          setIsRedirecting(false);
        }
      } catch (err: unknown) {
        if ((err as { digest?: string })?.digest?.startsWith?.("NEXT_REDIRECT")) {
          return;
        }
        setError(err instanceof Error ? err.message : "خطا در اتصال به درگاه پرداخت.");
        setIsRedirecting(false);
      }
    });
  }

  return (
    <>
      <form onSubmit={handleRetry} className="mb-4">
        <button
          type="submit"
          disabled={isPending || isRedirecting}
          className="btn-press flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3.5 font-bold text-white shadow-xs transition hover:bg-brand-strong active:bg-brand-strong disabled:opacity-50"
        >
          {isPending || isRedirecting ? (
            <span>در حال انتقال به درگاه بانکی…</span>
          ) : (
            <>
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>پرداخت سفارش (انتقال به درگاه بانکی)</span>
            </>
          )}
        </button>
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      </form>

      {/* Loading Overlay */}
      {isRedirecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div
            className="w-full max-w-sm rounded-2xl bg-surface p-7 text-center shadow-2xl border border-line flex flex-col items-center animate-in zoom-in-95 duration-200"
            dir="rtl"
          >
            <div className="relative mb-5 flex items-center justify-center">
              <div className="absolute h-24 w-24 rounded-full bg-brand/20 animate-ping duration-1000" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-brand/10 border-2 border-brand/30 shadow-inner">
                <svg className="animate-spin absolute h-20 w-20 text-brand" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-15" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.5" />
                  <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                <svg className="h-8 w-8 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
            </div>

            <h3 className="text-lg font-bold text-ink">در حال انتقال امن به درگاه بانکی…</h3>
            <p className="mt-2 text-xs sm:text-sm text-muted leading-relaxed">
              لطفاً چند لحظه شکیبا باشید. در حال اتصال به شبکه پرداخت الکترونیک شاپرک هستیم.
            </p>

            <div className="mt-4 w-full rounded-xl bg-surface-sunken p-3 text-xs text-muted flex items-center justify-between border border-line/60">
              <span>مبلغ سفارش:</span>
              <span className="font-bold text-sm text-brand-strong">
                <Price amountRial={amountRial} />
              </span>
            </div>

            <div className="mt-4 flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2 border border-amber-200/70">
              <span>⚠️</span>
              <span>لطفاً صفحه را نبندید و دکمه بازگشت را نزنید.</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
