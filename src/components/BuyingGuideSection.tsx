"use client";

import { useState } from "react";

interface StepItem {
  number: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  description: string;
  exampleTitle: string;
  exampleDetail: string;
  badge: string;
}

const BUYING_STEPS: readonly StepItem[] = [
  {
    number: "۱",
    shortTitle: "انتخاب رقم و وزن",
    title: "انتخاب رقم برنج و وزن بسته",
    subtitle: "بر اساس سلیقه، عطر، پخت و نیاز خانوار",
    description:
      "انواع برنج اصیل ایرانی (طارم هاشمی، دمسیاه، صدری، شیرودی، فجر و...) همراه با ویژگی‌های پخت معرفی شده‌اند. وزن بسته را متناسب با مصرف خود (۱، ۵، ۱۰ یا ۲۰ کیلوگرم) انتخاب کنید.",
    exampleTitle: "مثال عملی:",
    exampleDetail:
      "یک خانوار ۴ نفره، بسته ۱۰ کیلوگرمی «برنج طارم هاشمی گیلان» را با قیمت مصوب هر کیلوگرم به سبد خرید اضافه می‌کند.",
    badge: "تضمین اصالت رقم",
  },
  {
    number: "۲",
    shortTitle: "شناسنامه محموله",
    title: "بررسی شناسنامه محموله (Passport)",
    subtitle: "شفافیت مطلق در سال برداشت و کیفیت آزمایشگاهی",
    description:
      "تمام برنج‌ها دارای کد محموله یکتا هستند. با کلیک روی شناسنامه، استان و شهر شالیزار، سال برداشت دقیق شمسی، نوبت کشت، درصد شکستگی دانه و گواهی سلامت را مشاهده کنید.",
    exampleTitle: "مثال عملی:",
    exampleDetail:
      "بررسی کد محموله NED-1405-01: شالیزار علی‌آباد کتول، کشت سال ۱۴۰۵، درصد شکستگی زیر ۲٪ با گواهی سنجش خلوص ژنتیکی.",
    badge: "قابل استعلام با QR",
  },
  {
    number: "۳",
    shortTitle: "ورود پیامکی",
    title: "ورود آنی با شماره همراه",
    subtitle: "بدون نیاز به فرم‌های طولانی و رمزهای پیچیده",
    description:
      "برای خرید یا ورود به پروفایل، نیازی به ثبت نام قبلی نیست. شماره موبایل خود را وارد کرده و با پیامک تایید فوری ۵ رقمی در چند ثانیه وارد شوید.",
    exampleTitle: "مثال عملی:",
    exampleDetail:
      "وارد کردن شماره ۰۹۱۲XXXXXXX و درج کد یک‌بارمصرف. آدرس و اطلاعات پستی شما برای خریدهای بعدی نیز ذخیره می‌شود.",
    badge: "احراز هویت پیامکی",
  },
  {
    number: "۴",
    shortTitle: "شیوه ارسال",
    title: "انتخاب شیوه تحویل متناسب با بار",
    subtitle: "۵ روش متنوع از پیک و پست تا باربری سنگین و تحویل حضوری",
    description:
      "متناسب با وزن و فوریت سفارش، یکی از ۵ روش را انتخاب کنید: تحویل حضوری (رایگان)، پیک شهری، پست پیشتاز، تیپاکس، یا باربری ویژه کیسه‌های سنگین.",
    exampleTitle: "مثال عملی:",
    exampleDetail:
      "برای بسته ۱۰ کیلویی در تهران: ارسال با پیک یا تیپاکس؛ برای خرید خانوادگی ۵۰ کیلوگرم: ارسال با باربری با کرایه اقتصادی.",
    badge: "پوشش سراسری کشور",
  },
  {
    number: "۵",
    shortTitle: "ضمانت ۱۰ روزه",
    title: "پرداخت، تحویل و ضمانت ۱۰ روزه",
    subtitle: "پلمپ کارخانه با ضمانت بی‌قید و شرط پخت",
    description:
      "پرداخت امن از درگاه شاپرک انجام می‌شود. سفارش همراه با کد رهگیری ارسال شده و تا ۱۰ روز پس از تحویل دارای ضمانت کامل بازگشت است. امتیاز وفاداری نیز بلافاصله در پروفایل ثبت می‌شود.",
    exampleTitle: "مثال عملی:",
    exampleDetail:
      "تحویل بسته درب منزل با کد رهگیری پیامک‌شده؛ نمونه پخت تست می‌شود و تمبر رقم هاشمی به پاسپورت برنج پروفایل شما افزوده می‌گردد.",
    badge: "۱۰ روز ضمانت بازگشت",
  },
];

function StepDetailCard({
  step,
  activeIndex,
  onSelectStep,
  compact = false,
  onClose,
}: {
  step: StepItem;
  activeIndex: number;
  onSelectStep: (idx: number) => void;
  compact?: boolean;
  onClose?: () => void;
}) {
  return (
    <div
      className={`rounded-xl border border-line bg-surface-sunken/50 transition-all animate-in fade-in duration-150 ${
        compact ? "mt-3 p-4" : "p-5 sm:p-6"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
              {step.number}
            </span>
            <h3 className={compact ? "text-base font-bold text-ink" : "text-lg font-bold text-ink"}>
              {step.title}
            </h3>
          </div>
          <p className="mt-1 text-xs sm:text-sm font-medium text-brand">{step.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
            {step.badge}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن جزئیات راهنما"
              className="btn-press rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-muted hover:border-brand hover:text-ink"
            >
              بستن ✕
            </button>
          )}
        </div>
      </div>

      <p className="mt-3 leading-relaxed text-ink/90 text-xs sm:text-sm">{step.description}</p>

      {/* Practical Example Box */}
      <div className="mt-4 rounded-lg border border-brand/20 bg-brand/5 p-3.5">
        <div className="flex items-center gap-2 font-semibold text-xs sm:text-sm text-brand-strong">
          <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{step.exampleTitle}</span>
        </div>
        <p className="mt-1 text-xs sm:text-sm text-ink leading-relaxed font-normal">{step.exampleDetail}</p>
      </div>

      {/* Stepper Navigation Buttons */}
      <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-3">
        <button
          type="button"
          onClick={() => onSelectStep(Math.max(0, activeIndex - 1))}
          disabled={activeIndex === 0}
          className="btn-press rounded-md px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink disabled:opacity-30"
        >
          ← مرحله قبلی
        </button>

        <span className="text-xs text-muted tabular">گام {activeIndex + 1} از ۵</span>

        <button
          type="button"
          onClick={() => onSelectStep(Math.min(BUYING_STEPS.length - 1, activeIndex + 1))}
          disabled={activeIndex === BUYING_STEPS.length - 1}
          className="btn-press rounded-md bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-30"
        >
          مرحله بعدی →
        </button>
      </div>
    </div>
  );
}

export function BuyingGuideSection({
  className = "",
  variant = "full",
}: {
  className?: string;
  variant?: "full" | "snippet";
}) {
  const [activeStep, setActiveStep] = useState(0);
  const [snippetExpandedStep, setSnippetExpandedStep] = useState<number | null>(null);

  if (variant === "snippet") {
    const activeSnippetStep =
      snippetExpandedStep !== null ? BUYING_STEPS[snippetExpandedStep] : null;

    return (
      <section
        className={`rounded-2xl border border-brand/20 bg-surface-sunken/70 px-3.5 py-2.5 sm:px-4 shadow-2xs ${className}`}
        aria-label="راهنمای مشتریان و مراحل خرید از دست"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-strong">
              <span>📖</span>
              <span>راهنمای مشتریان:</span>
            </span>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {BUYING_STEPS.map((step, idx) => {
                const isSelected = snippetExpandedStep === idx;
                return (
                  <button
                    key={step.number}
                    type="button"
                    aria-expanded={isSelected}
                    onClick={() =>
                      setSnippetExpandedStep((prev) => (prev === idx ? null : idx))
                    }
                    className={`btn-press shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                      isSelected
                        ? "border-brand bg-brand text-white font-bold shadow-2xs"
                        : "border-line/80 bg-surface text-ink/85 hover:border-brand/50 hover:text-brand-strong"
                    }`}
                  >
                    <span className={isSelected ? "text-white" : "font-bold text-brand"}>
                      {step.number}.
                    </span>
                    <span>{step.shortTitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() =>
                setSnippetExpandedStep((prev) => (prev === null ? 0 : null))
              }
              aria-expanded={snippetExpandedStep !== null}
              className="btn-press rounded-full border border-brand/25 bg-brand/5 px-2.5 py-1 text-brand-strong hover:bg-brand/15 transition cursor-pointer"
            >
              {snippetExpandedStep !== null ? "بستن راهنما ▴" : "مشاهده جزئیات ▾"}
            </button>
            <a href="/guides" className="text-brand hover:text-brand-strong hover:underline">
              راهنمای خرید و مقالات
            </a>
            <span className="text-muted/40">·</span>
            <a href="/support" className="text-muted hover:text-brand-strong hover:underline">
              پشتیبانی
            </a>
          </div>
        </div>

        {activeSnippetStep && snippetExpandedStep !== null && (
          <StepDetailCard
            step={activeSnippetStep}
            activeIndex={snippetExpandedStep}
            onSelectStep={(idx) => setSnippetExpandedStep(idx)}
            compact
            onClose={() => setSnippetExpandedStep(null)}
          />
        )}
      </section>
    );
  }

  return (
    <section
      className={`rounded-2xl border border-line bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)] ${className}`}
      aria-label="راهنمای مراحل خرید از دست"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-brand">
            راهنمای گام‌به‌گام و شفاف
          </span>
          <h2 className="mt-1 text-2xl font-bold text-ink">مراحل خرید از شالیزار تا منزل</h2>
        </div>
        <div className="rounded-full bg-brand/10 px-3 py-1 text-xs font-semibold text-brand">
          با مثال واقعی هر مرحله
        </div>
      </div>

      {/* Stepper Tabs */}
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {BUYING_STEPS.map((step, idx) => {
          const isCurrent = idx === activeStep;
          return (
            <button
              key={step.number}
              type="button"
              onClick={() => setActiveStep(idx)}
              className={`btn-press flex flex-col items-start gap-1 rounded-xl p-3 text-right transition-all ${
                isCurrent
                  ? "bg-brand text-white shadow-xs"
                  : "bg-surface-sunken text-muted hover:bg-surface-sunken/80 hover:text-ink"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrent ? "bg-white text-brand" : "bg-line text-ink"
                  }`}
                >
                  {step.number}
                </span>
                <span className="text-[10px] opacity-80">{step.badge}</span>
              </div>
              <span className="mt-1 text-xs font-bold leading-snug line-clamp-2">
                {step.title}
              </span>
            </button>
          );
        })}
      </div>

      <StepDetailCard
        step={BUYING_STEPS[activeStep]!}
        activeIndex={activeStep}
        onSelectStep={setActiveStep}
      />
    </section>
  );
}
