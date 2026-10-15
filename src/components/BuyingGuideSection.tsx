"use client";

import { useState } from "react";

interface StepItem {
  number: string;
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
    title: "بررسی شناسنامه محموله (Passport)",
    subtitle: "شفافیت مطلق در سال برداشت و کیفیت آزمایشگاهی",
    description:
      "تمام برنج‌ها دارای کد محموله یکتا هستند. با کلیک روی شناسنامه، استان و شهر شالیزار، سال برداشت دقیق شمسی، نوبت کشت، درصد شکستگی دانه و گواهی سلامت را مشاهده کنید.",
    exampleTitle: "مثال عملی:",
    exampleDetail:
      "بررسی کد محموله HSH-1405-02: شالیزار فریدونکنار، کشت اول سال ۱۴۰۵، درصد شکستگی زیر ۲٪ با گواهی سنجش خلوص ژنتیکی.",
    badge: "قابل استعلام با QR",
  },
  {
    number: "۳",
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

export function BuyingGuideSection({ className = "" }: { className?: string }) {
  const [activeStep, setActiveStep] = useState(0);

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

      {/* Active Step Content Card */}
      {(() => {
        const step = BUYING_STEPS[activeStep]!;
        return (
          <div className="rounded-xl border border-line bg-surface-sunken/50 p-5 sm:p-6 transition-all animate-in fade-in duration-150">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                    {step.number}
                  </span>
                  <h3 className="text-lg font-bold text-ink">{step.title}</h3>
                </div>
                <p className="mt-1 text-sm font-medium text-brand">{step.subtitle}</p>
              </div>
              <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
                {step.badge}
              </span>
            </div>

            <p className="mt-4 leading-relaxed text-ink/90 text-sm sm:text-base">
              {step.description}
            </p>

            {/* Practical Example Box */}
            <div className="mt-5 rounded-lg border border-brand/20 bg-brand/5 p-4">
              <div className="flex items-center gap-2 font-semibold text-sm text-brand-strong">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{step.exampleTitle}</span>
              </div>
              <p className="mt-1 text-sm text-ink leading-relaxed font-normal">
                {step.exampleDetail}
              </p>
            </div>

            {/* Stepper Navigation Buttons */}
            <div className="mt-6 flex items-center justify-between border-t border-line/60 pt-4">
              <button
                type="button"
                onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
                disabled={activeStep === 0}
                className="btn-press rounded-md px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink disabled:opacity-30"
              >
                ← مرحله قبلی
              </button>

              <span className="text-xs text-muted tabular">
                گام {activeStep + 1} از ۵
              </span>

              <button
                type="button"
                onClick={() => setActiveStep((prev) => Math.min(BUYING_STEPS.length - 1, prev + 1))}
                disabled={activeStep === BUYING_STEPS.length - 1}
                className="btn-press rounded-md bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-30"
              >
                مرحله بعدی →
              </button>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
