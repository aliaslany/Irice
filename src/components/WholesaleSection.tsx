"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toPersianDigits } from "../globals/digits";
import {
  buildWholesaleTelegramLinks,
  normalizeIranianMobile,
  parseWholesaleWeightKg,
  WHOLESALE_MIN_WEIGHT_KG,
  WHOLESALE_MIXED_OPTION,
  WHOLESALE_QUICK_WEIGHTS_KG,
  WHOLESALE_TELEGRAM_USERNAME,
} from "../modules/wholesale/links";

export interface WholesaleVarietyOption {
  slug: string;
  nameFa: string;
}

export interface WholesaleSectionProps {
  varieties: ReadonlyArray<WholesaleVarietyOption>;
  defaultVarietySlug?: string | undefined;
  supportPhoneFa: string;
  supportPhoneTel: string;
  supportEmail: string;
}

function TelegramPaperPlaneIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M21.94 4.34a1.5 1.5 0 0 0-1.56-.22L2.86 11.42a1.35 1.35 0 0 0 .08 2.52l4.38 1.43 1.72 5.34a1.1 1.1 0 0 0 1.84.44l2.49-2.41 4.44 3.28a1.45 1.45 0 0 0 2.28-.85l2.57-15.46a1.5 1.5 0 0 0-.72-1.37ZM9.62 15.17l-.62 3.16-1.18-3.66 9.88-6.44-8.08 6.94Z" />
    </svg>
  );
}

export function WholesaleSection({
  varieties,
  defaultVarietySlug,
  supportPhoneFa,
  supportPhoneTel,
  supportEmail,
}: WholesaleSectionProps) {
  const initialSlug = useMemo(() => {
    if (defaultVarietySlug && varieties.some((v) => v.slug === defaultVarietySlug)) {
      return defaultVarietySlug;
    }
    return varieties[0]?.slug ?? "__mixed__";
  }, [defaultVarietySlug, varieties]);

  const [selectedSlug, setSelectedSlug] = useState<string>(initialSlug);
  const [weightInput, setWeightInput] = useState<string>(String(WHOLESALE_MIN_WEIGHT_KG));
  const [contactName, setContactName] = useState<string>("");
  const [mobile, setMobile] = useState<string>("");
  const [city, setCity] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(Boolean(defaultVarietySlug));

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromLocation = () => {
      const hash = window.location.hash;
      const hashPrefix = "#wholesale-";
      const hashSlug = hash.startsWith(hashPrefix) ? decodeURIComponent(hash.slice(hashPrefix.length)) : null;
      const paramSlug = new URLSearchParams(window.location.search).get("wholesaleVariety");
      const requestedSlug = hashSlug || paramSlug;
      if (requestedSlug && varieties.some((v) => v.slug === requestedSlug)) {
        setSelectedSlug(requestedSlug);
        setIsExpanded(true);
      } else if (hash === "#wholesale" || hash.startsWith(hashPrefix)) {
        setIsExpanded(true);
      }
    };
    syncFromLocation();
    window.addEventListener("hashchange", syncFromLocation);
    return () => window.removeEventListener("hashchange", syncFromLocation);
  }, [varieties]);

  const showExpanded = isExpanded || submittedRef !== null;

  const selectedVariety = varieties.find((v) => v.slug === selectedSlug);
  const selectedVarietyName = selectedVariety?.nameFa ?? WHOLESALE_MIXED_OPTION;
  const parsedWeight = parseWholesaleWeightKg(weightInput);
  const effectiveWeight =
    parsedWeight !== null && parsedWeight >= WHOLESALE_MIN_WEIGHT_KG
      ? parsedWeight
      : WHOLESALE_MIN_WEIGHT_KG;

  const telegramLinks = useMemo(
    () =>
      buildWholesaleTelegramLinks({
        varietyName: selectedVarietyName,
        weightKg: effectiveWeight,
        contactName,
        mobile: normalizeIranianMobile(mobile) || mobile,
        city,
        notes,
      }),
    [selectedVarietyName, effectiveWeight, contactName, mobile, city, notes],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (parsedWeight === null || parsedWeight < WHOLESALE_MIN_WEIGHT_KG) {
      setErrorMessage(`حداقل وزن برای سفارش عمده ${toPersianDigits(String(WHOLESALE_MIN_WEIGHT_KG))} کیلوگرم است.`);
      return;
    }

    const cleanMobile = normalizeIranianMobile(mobile);
    if (!/^09\d{9}$/.test(cleanMobile)) {
      setErrorMessage("لطفاً شماره موبایل معتبر وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹).");
      return;
    }

    if (contactName.trim().length < 2) {
      setErrorMessage("لطفاً نام خود یا نام مجموعه را وارد کنید.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/wholesale-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          varietyName: selectedVarietyName,
          varietySlug: selectedVariety?.slug ?? null,
          weightKg: parsedWeight,
          contactName: contactName.trim(),
          mobile: cleanMobile,
          city: city.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setErrorMessage(data.message || "ثبت درخواست انجام نشد. لطفاً دوباره تلاش کنید.");
        return;
      }
      setSubmittedRef(data.referenceCode || "ثبت‌شده");
    } catch {
      setErrorMessage("خطا در ارتباط با سرور. می‌توانید پیام خود را مستقیماً در تلگرام ارسال کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="wholesale"
      aria-labelledby="wholesale-heading"
      className={`mt-10 rounded-2xl border border-brand/25 bg-gradient-to-br from-surface via-surface to-brand/5 shadow-[var(--shadow-card)] transition-all ${
        showExpanded ? "p-5 sm:p-8" : "px-4 py-3.5 sm:px-6 sm:py-4"
      }`}
    >
      {/* Compact Snippet Header (collapsed by default) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-[11px] font-bold text-accent">
              <span>🏭</span>
              <span>فروش عمده و سازمانی (بالای {toPersianDigits(String(WHOLESALE_MIN_WEIGHT_KG))} کیلوگرم)</span>
            </span>
            <h2
              id="wholesale-heading"
              className="text-base sm:text-lg font-extrabold tracking-tight text-ink"
            >
              خرید عمده برنج مستقیم از شالیکوبی
            </h2>
          </div>
          {!showExpanded && (
            <p className="text-xs text-muted leading-relaxed">
              ویژه رستوران‌ها، کترینگ‌ها، شرکت‌ها و هیئت‌ها؛ قیمت همکاری روز، ارسال نمونه پخت و بارنامه باربری.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!showExpanded && (
            <a
              href={telegramLinks.appUrl}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900 transition hover:bg-sky-100"
            >
              <TelegramPaperPlaneIcon className="h-3.5 w-3.5 shrink-0 text-[#0088cc]" />
              <span>استعلام در تلگرام</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={showExpanded}
            aria-controls="wholesale-panel"
            className={`btn-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              showExpanded
                ? "border border-line bg-surface-sunken text-ink hover:border-brand"
                : "bg-brand text-white shadow-xs hover:bg-brand-strong"
            }`}
          >
            <span>{showExpanded ? "بستن فرم عمده" : "ثبت درخواست / استعلام عمده"}</span>
            <span>{showExpanded ? "▴" : "▾"}</span>
          </button>
        </div>
      </div>

      {showExpanded && (
        <div
          id="wholesale-panel"
          className="mt-6 grid grid-cols-1 gap-8 border-t border-brand/15 pt-6 lg:grid-cols-12 lg:items-start animate-in fade-in duration-150"
        >
          {/* Right column: Wholesale value prop + Direct Telegram & Phone CTAs */}
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs sm:text-sm leading-relaxed text-muted">
              ویژه رستوران‌ها، کترینگ‌ها، شرکت‌ها، هیئت‌ها و خریدهای گروهی بالای{" "}
              <strong className="text-ink">{toPersianDigits("100")} کیلوگرم</strong>. بار یکدست، مستقیم از کارخانه
              با کد شناسنامه محموله و ارسال سریع با باربری بین‌شهری.
            </p>

          <ul className="space-y-2.5 text-xs sm:text-sm text-ink/90">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[11px] font-bold text-brand-strong">
                ✓
              </span>
              <span>
                <strong>قیمت همکاری مستقیم از شالیکوبی:</strong> محاسبه نرخ روز متناسب با تناژ سفارش
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[11px] font-bold text-brand-strong">
                ✓
              </span>
              <span>
                <strong>ارسال نمونه پخت پیش از بارگیری عمده:</strong> تست عطر و قدکشیدن قبل از خرید نهایی تناژ بالا
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[11px] font-bold text-brand-strong">
                ✓
              </span>
              <span>
                <strong>بسته‌بندی و ارسال مطمئن:</strong> کیسه ۱۰ تا ۵۰ کیلویی متقال یا لمینت + بارنامه رسمی باربری
              </span>
            </li>
          </ul>

          {/* Direct Telegram App CTA & Fallback + Phone */}
          <div className="rounded-2xl border border-sky-200/80 bg-sky-50/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-sky-950">
                استعلام فوری قیمت عمده در تلگرام:
              </span>
              <span dir="ltr" className="text-[11px] font-semibold text-sky-800">
                @{WHOLESALE_TELEGRAM_USERNAME}
              </span>
            </div>

            <p className="text-[11px] leading-relaxed text-sky-900/80">
              با کلیک روی دکمه زیر، <strong>اپلیکیشن تلگرام</strong> مستقیم باز شده و پیام درخواست عمده{" "}
              <strong className="text-sky-950">«{selectedVarietyName}»</strong>{" "}
              ({toPersianDigits(String(effectiveWeight))} کیلوگرم) برای{" "}
              <span dir="ltr" className="font-semibold">@{WHOLESALE_TELEGRAM_USERNAME}</span> آماده ارسال می‌شود:
            </p>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <a
                href={telegramLinks.appUrl}
                className="btn-press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0088cc] px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-xs transition hover:bg-[#0077b5]"
              >
                <TelegramPaperPlaneIcon className="h-4 w-4 shrink-0" />
                <span>ارتباط مستقیم در اپ تلگرام (@{WHOLESALE_TELEGRAM_USERNAME})</span>
              </a>

              <a
                href={telegramLinks.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-press inline-flex items-center justify-center rounded-xl border border-sky-300 bg-white px-3.5 py-3 text-xs font-semibold text-sky-900 transition hover:bg-sky-100/70"
              >
                نسخه وب (t.me)
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <a
              href={supportPhoneTel}
              className="btn-press inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 font-bold text-brand-strong transition hover:border-brand"
            >
              <span>📞</span>
              <span>تماس مستقیم واحد عمده:</span>
              <span dir="ltr" className="tabular">{supportPhoneFa}</span>
            </a>

            <a
              href={`mailto:${supportEmail}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-brand hover:underline"
            >
              <span>✉️</span>
              <span dir="ltr">{supportEmail}</span>
            </a>
          </div>
        </div>

        {/* Left column: Fuller model — Short Wholesale Inquiry Form */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-line/80 bg-surface p-5 sm:p-6 shadow-xs">
            <h3 className="text-base sm:text-lg font-bold text-ink">
              ثبت فرم پیش‌فاکتور و استعلام قیمت عمده
            </h3>
            <p className="mt-1 text-xs text-muted">
              مشخصات سفارش را وارد کنید تا هم قیمت روز برایتان ارسال شود و هم پیام آماده تلگرام تنظیم گردد.
            </p>

            {submittedRef ? (
              <div className="mt-5 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-5 space-y-4">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                    ✓
                  </span>
                  <div>
                    <p className="text-sm font-bold text-emerald-950">
                      درخواست خرید عمده شما با موفقیت ثبت شد
                    </p>
                    <p className="mt-1 text-xs text-emerald-900">
                      کد پیگیری: <code dir="ltr" className="rounded bg-white/80 px-1.5 py-0.5 font-bold">{submittedRef}</code> ·
                      کارشناسان واحد فروش عمده به‌زودی با شماره <span dir="ltr" className="font-semibold">{mobile}</span> تماس می‌گیرند.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <a
                    href={telegramLinks.appUrl}
                    className="btn-press inline-flex items-center gap-2 rounded-xl bg-[#0088cc] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0077b5]"
                  >
                    <TelegramPaperPlaneIcon className="h-4 w-4" />
                    <span>ارسال فوری همین درخواست در تلگرام</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedRef(null);
                      setNotes("");
                    }}
                    className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/60 cursor-pointer"
                  >
                    ثبت درخواست جدید
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {/* 1. Product selector */}
                <div>
                  <label htmlFor="wholesale-variety" className="mb-1.5 block text-xs font-bold text-ink">
                    انتخاب محصول عمده
                  </label>
                  <select
                    id="wholesale-variety"
                    value={selectedSlug}
                    onChange={(e) => setSelectedSlug(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-sunken/50 px-3.5 py-2.5 text-xs sm:text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  >
                    {varieties.map((item) => (
                      <option key={item.slug} value={item.slug}>
                        {item.nameFa}
                      </option>
                    ))}
                    <option value="__mixed__">{WHOLESALE_MIXED_OPTION}</option>
                  </select>
                </div>

                {/* 2. Weight selector (>= 100 kg) */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="wholesale-weight" className="text-xs font-bold text-ink">
                      وزن درخواستی (حداقل {toPersianDigits("100")} کیلوگرم)
                    </label>
                    <span className="text-[11px] text-muted">به کیلوگرم</span>
                  </div>

                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {WHOLESALE_QUICK_WEIGHTS_KG.map((kgOption) => {
                      const active = parsedWeight === kgOption;
                      return (
                        <button
                          key={kgOption}
                          type="button"
                          onClick={() => setWeightInput(String(kgOption))}
                          className={`btn-press rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? "border-brand bg-brand/10 text-brand-strong"
                              : "border-line/80 bg-surface-sunken/60 text-muted hover:border-brand/50 hover:text-ink"
                          }`}
                        >
                          {toPersianDigits(kgOption.toLocaleString("en-US"))} کیلو
                        </button>
                      );
                    })}
                  </div>

                  <input
                    id="wholesale-weight"
                    type="text"
                    inputMode="numeric"
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                    placeholder="مثلاً ۲۵۰"
                    className="w-full rounded-xl border border-line bg-surface-sunken/50 px-3.5 py-2.5 text-xs sm:text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                    required
                  />
                </div>

                {/* 3. Contact Name + Mobile */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wholesale-name" className="mb-1.5 block text-xs font-bold text-ink">
                      نام یا نام مجموعه
                    </label>
                    <input
                      id="wholesale-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="مثلاً رستوران بهار / علی رضایی"
                      className="w-full rounded-xl border border-line bg-surface-sunken/50 px-3.5 py-2.5 text-xs sm:text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="wholesale-mobile" className="mb-1.5 block text-xs font-bold text-ink">
                      شماره موبایل تماس
                    </label>
                    <input
                      id="wholesale-mobile"
                      type="tel"
                      dir="ltr"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="09123456789"
                      className="w-full rounded-xl border border-line bg-surface-sunken/50 px-3.5 py-2.5 text-xs sm:text-sm text-ink text-left focus:border-brand focus:bg-surface focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {/* 4. City + Notes */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wholesale-city" className="mb-1.5 block text-xs font-bold text-ink">
                      شهر مقصد (اختیاری)
                    </label>
                    <input
                      id="wholesale-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="مثلاً تهران، مشهد، اصفهان"
                      className="w-full rounded-xl border border-line bg-surface-sunken/50 px-3.5 py-2.5 text-xs sm:text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="wholesale-notes" className="mb-1.5 block text-xs font-bold text-ink">
                      نوع بسته یا توضیح (اختیاری)
                    </label>
                    <input
                      id="wholesale-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="مثلاً کیسه ۱۰ یا ۵۰ کیلویی"
                      className="w-full rounded-xl border border-line bg-surface-sunken/50 px-3.5 py-2.5 text-xs sm:text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
                    />
                  </div>
                </div>

                {errorMessage && (
                  <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-xs font-semibold text-danger">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-press flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-xs transition hover:bg-brand-strong disabled:opacity-60 cursor-pointer"
                >
                  <span>{submitting ? "در حال ثبت درخواست..." : "ثبت درخواست پیش‌فاکتور عمده"}</span>
                  {!submitting && <span>←</span>}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
      )}
    </section>
  );
}

/** Compact wholesale callout bar for individual product pages (/rice/[slug]). */
export function WholesaleProductBanner({
  varietyName,
  varietySlug,
  supportPhoneFa,
  supportPhoneTel,
}: {
  varietyName: string;
  varietySlug: string;
  supportPhoneFa: string;
  supportPhoneTel: string;
}) {
  const telegram = buildWholesaleTelegramLinks({
    varietyName,
    weightKg: WHOLESALE_MIN_WEIGHT_KG,
  });

  return (
    <section
      aria-label={`خرید عمده ${varietyName}`}
      className="mb-8 rounded-2xl border border-sky-200/80 bg-gradient-to-l from-sky-50/70 via-surface to-brand/5 p-5 sm:p-6 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-bold text-accent">
              🏭 سفارش عمده بالای {toPersianDigits("100")} کیلوگرم
            </span>
            <h2 className="text-base sm:text-lg font-bold text-ink">
              قصد خرید عمده «{varietyName}» را دارید؟
            </h2>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            برای رستوران‌ها، شرکت‌ها و خریدهای بالای {toPersianDigits("100")} کیلوگرم، قیمت مستقیم شالیکوبی و ارسال با باربری ارائه می‌شود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={telegram.appUrl}
            className="btn-press inline-flex items-center gap-2 rounded-xl bg-[#0088cc] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0077b5]"
          >
            <TelegramPaperPlaneIcon className="h-4 w-4 shrink-0" />
            <span>درخواست عمده در تلگرام (@{WHOLESALE_TELEGRAM_USERNAME})</span>
          </a>

          <a
            href={`/#wholesale-${encodeURIComponent(varietySlug)}`}
            className="btn-press inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
          >
            <span>فرم پیش‌فاکتور</span>
            <span>←</span>
          </a>

          <a
            href={supportPhoneTel}
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-strong hover:underline px-1"
            title="تماس تلفنی واحد فروش عمده"
          >
            <span>📞</span>
            <span dir="ltr">{supportPhoneFa}</span>
          </a>
        </div>
      </div>
    </section>
  );
}
