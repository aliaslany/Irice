"use client";

/**
 * Two-step phone login, inline on the checkout page.
 *
 * Calling a "use server" action directly from a client component (rather
 * than only via a <form action>) is how the phone -> code step transition is
 * driven without a full page navigation between them; `router.refresh()`
 * after a successful verify re-runs the checkout page's Server Component so
 * it picks up the now-set session cookie.
 */
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestOtpAction, verifyOtpAction, type ActionResult } from "../_actions/identity-actions";
import { toLatinDigits, toPersianDigits } from "../../globals/digits";

/** Dev/staging convenience only — see /api/dev/last-otp; a 404 (ALLOW_DEV_OTP_PEEK unset) is silent here. */
async function peekDevCode(mobile: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/dev/last-otp?mobile=${encodeURIComponent(mobile)}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { code?: string };
    return body.code ?? null;
  } catch {
    return null;
  }
}

export function OtpLogin({ isDev, redirectTo }: { isDev: boolean; redirectTo?: string }) {
  // `isDev` is really "the peek endpoint might work" — the fetch 404s harmlessly when it doesn't.
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [smsStatus, setSmsStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [countdown, setCountdown] = useState(120);
  const [webOtpActive, setWebOtpActive] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const pendingOtpRequestRef = useRef<Promise<ActionResult> | null>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);

  // Countdown timer for resending OTP
  useEffect(() => {
    if (step !== "code" || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, countdown]);

  // Focus code input when transitioning to code step
  useEffect(() => {
    if (step === "code") {
      const timer = setTimeout(() => codeInputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [step]);

  function triggerOtpRequest(targetMobile: string) {
    setSmsStatus("sending");
    const promise = requestOtpAction(targetMobile);
    pendingOtpRequestRef.current = promise;

    promise
      .then(async (result) => {
        if (!result.ok) {
          setSmsStatus("error");
          setError(result.error ?? "ارسال کد پیامکی با خطا مواجه شد.");
        } else {
          setSmsStatus("sent");
          if (isDev) {
            const devCode = await peekDevCode(targetMobile);
            if (devCode) setCode(toLatinDigits(devCode));
          }
        }
      })
      .catch(() => {
        setSmsStatus("error");
        setError("خطا در برقراری ارتباط با سامانه پیامک. لطفاً دوباره تلاش کنید.");
      });
  }

  function handleResend() {
    setError(null);
    setCountdown(120);
    const normalizedMobile = toLatinDigits(mobile).replace(/[\s\-]/g, "").trim();
    triggerOtpRequest(normalizedMobile);
  }

  // WebOTP API for modern mobile browsers (e.g. Chrome on Android)
  useEffect(() => {
    if (step !== "code") return;
    if (typeof window === "undefined" || !("OTPCredential" in window)) return;

    const ac = new AbortController();
    setWebOtpActive(true);

    navigator.credentials
      .get({
        // @ts-expect-error WebOTP API credential type
        otp: { transport: ["sms"] },
        signal: ac.signal,
      })
      .then((otpCredential: unknown) => {
        const otp = otpCredential as { code?: string } | null;
        if (otp?.code) {
          const autoCode = toLatinDigits(String(otp.code)).replace(/\D/g, "").slice(0, 5);
          if (autoCode) {
            setCode(autoCode);
            if (autoCode.length === 5) {
              const normalizedMobile = toLatinDigits(mobile).replace(/[\s\-]/g, "").trim();
              executeVerify(normalizedMobile, autoCode);
            }
          }
        }
      })
      .catch(() => {
        // Silent fallback when user cancels, dismisses, or feature unavailable
      })
      .finally(() => {
        setWebOtpActive(false);
      });

    return () => {
      ac.abort();
      setWebOtpActive(false);
    };
  }, [step, mobile]);

  function submitPhone(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalizedMobile = toLatinDigits(mobile).replace(/[\s\-]/g, "").trim();

    // Client-side instant validation: 11 digits starting with 09
    if (!/^09\d{9}$/.test(normalizedMobile)) {
      setError("شماره موبایل باید ۱۱ رقم باشد و با ۰۹ آغاز شود (مثال: ۰۹۱۲۳۴۵۶۷۸۹).");
      return;
    }

    // Immediately switch to code step for instant UX without waiting for SMS API response
    setStep("code");
    setCode("");
    setCountdown(120);
    triggerOtpRequest(normalizedMobile);
  }

  function executeVerify(normalizedMobile: string, inputCode: string) {
    setError(null);
    startTransition(async () => {
      // If the SMS request is still in flight, wait for it to complete first
      if (pendingOtpRequestRef.current) {
        try {
          const reqRes = await pendingOtpRequestRef.current;
          if (!reqRes.ok) {
            setError(reqRes.error ?? "ارسال کد با خطا مواجه شده بود.");
            return;
          }
        } catch {
          setError("خطا در ارسال کد پیامکی.");
          return;
        }
      }

      const result = await verifyOtpAction(normalizedMobile, inputCode);
      if (!result.ok) {
        setError(result.error ?? "کد نامعتبر است.");
        return;
      }
      if (redirectTo) {
        router.push(redirectTo);
      } else {
        router.refresh();
      }
    });
  }

  function submitCode(e: React.FormEvent) {
    e.preventDefault();
    const normalizedMobile = toLatinDigits(mobile).replace(/[\s\-]/g, "").trim();
    const normalizedCode = toLatinDigits(code).replace(/[\s\-]/g, "").trim();
    if (normalizedCode.length !== 5) {
      setError("لطفاً کد ۵ رقمی تأیید را به صورت کامل وارد نمایید.");
      return;
    }
    executeVerify(normalizedMobile, normalizedCode);
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-5 sm:p-6 shadow-sm">
      <h2 className="mb-4 font-bold text-base sm:text-lg">ورود با شماره موبایل</h2>

      {step === "phone" ? (
        <form onSubmit={submitPhone} className="flex flex-col gap-3">
          <label htmlFor="mobile-input" className="text-sm font-medium text-muted">
            شماره همراه خود را وارد کنید:
          </label>
          <input
            id="mobile-input"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            value={mobile}
            onChange={(e) => {
              setMobile(toLatinDigits(e.target.value));
              if (error) setError(null);
            }}
            className="ltr-run rounded-lg border border-line bg-surface-sunken px-3.5 py-2.5 text-left font-mono tracking-wider text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
            dir="ltr"
            required
            autoFocus
          />
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-white transition hover:bg-brand-strong active:scale-[0.99] shadow-sm text-sm"
          >
            ادامه و دریافت کد تأیید
          </button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted">
              کد ارسال‌شده به <strong className="text-foreground font-mono ltr-run">{mobile}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setStep("phone");
                setError(null);
              }}
              className="text-xs text-brand hover:underline font-semibold"
            >
              تغییر شماره
            </button>
          </div>

          {/* SMS Status Indicator */}
          {smsStatus === "sending" && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-500/20">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600"></span>
              </span>
              <span>در حال ارسال پیامک… (می‌توانید پیشاپیش کد را وارد نمایید)</span>
            </div>
          )}

          {smsStatus === "sent" && (
            <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              <span>✓ پیامک حاوی کد تأیید برای شما ارسال شد.</span>
            </div>
          )}

          {webOtpActive && (
            <div className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 border border-emerald-200">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
              </span>
              <span>دریافت خودکار پیامک فعال است...</span>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <input
              ref={codeInputRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={5}
              placeholder="— — — — —"
              value={code}
              onChange={(e) => {
                const val = toLatinDigits(e.target.value).replace(/\D/g, "").slice(0, 5);
                setCode(val);
                if (error) setError(null);
                if (val.length === 5) {
                  const normalizedMobile = toLatinDigits(mobile).replace(/[\s\-]/g, "").trim();
                  executeVerify(normalizedMobile, val);
                }
              }}
              className="ltr-run rounded-lg border border-line bg-surface-sunken px-3 py-2.5 text-center text-xl tracking-[0.5em] font-mono font-bold focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
              dir="ltr"
              required
              autoFocus
            />
          </div>

          <button
            type="submit"
            disabled={pending || code.length !== 5}
            className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50 active:scale-[0.99] text-sm shadow-sm"
          >
            {pending ? "در حال تأیید کد ورود…" : "ورود به حساب"}
          </button>

          <div className="flex items-center justify-between text-xs text-muted pt-1">
            {countdown > 0 ? (
              <span>
                ارسال مجدد کد تا{" "}
                <span className="font-mono font-bold">
                  {toPersianDigits(
                    `${Math.floor(countdown / 60)}:${(countdown % 60).toString().padStart(2, "0")}`
                  )}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={pending}
                className="font-bold text-brand hover:underline"
              >
                ارسال مجدد پیامک کد تأیید
              </button>
            )}
          </div>
        </form>
      )}

      {error && (
        <div className="mt-3 rounded-lg bg-rose-500/10 border border-rose-500/20 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
    </div>
  );
}
