"use client";

import { useState, useTransition } from "react";
import { formatJalali } from "../../../globals/date";
import { toPersianDigits } from "../../../globals/digits";
import { submitGuideCommentAction } from "../../_actions/guide-comments-actions";
import type { FormattedGuideComment, GuideCommentSummary } from "../../../modules/comments/guide-comments";

interface GuideCommentSectionProps {
  slug: string;
  guideTitle: string;
  initialComments: FormattedGuideComment[];
  summary: GuideCommentSummary;
}

const RATING_LABELS: Record<number, string> = {
  5: "عالی و بسیار کاربردی",
  4: "خیلی خوب",
  3: "مفید و قابل قبول",
  2: "متوسط",
  1: "نیاز به تکمیل",
};

export function GuideCommentSection({
  slug,
  guideTitle,
  initialComments,
  summary,
}: GuideCommentSectionProps) {
  const [rating, setRating] = useState<number | null>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  const shownRating = hoverRating ?? rating;

  async function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await submitGuideCommentAction(formData);
      if (!result.ok) {
        setError(result.error ?? "خطایی رخ داد. لطفاً فیلدهای الزامی را بررسی کنید.");
        return;
      }
      setSuccess(true);
    });
  }

  return (
    <section aria-label="دیدگاه‌ها و نظرات" className="mt-14 border-t border-line/80 pt-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">
            دیدگاه‌ها و پرسش‌های همراهان
          </h2>
          <p className="mt-1 text-sm text-muted">
            تجربه، پرسش یا نظر خود را درباره راهنمای «{guideTitle}» به اشتراک بگذارید.
          </p>
        </div>
        {summary.count > 0 && (
          <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-sm">
            <span className="font-bold text-brand">
              {toPersianDigits(String(summary.count))}
            </span>
            <span className="text-muted">دیدگاه ثبت‌شده</span>
            {summary.averageRating && (
              <>
                <span className="text-line">|</span>
                <span className="font-semibold text-accent">
                  ★ {toPersianDigits(summary.averageRating.toFixed(1))}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Comment Submission Form Card */}
      <div className="mb-10 rounded-2xl border border-line/80 bg-surface p-6 shadow-sm sm:p-8">
        <h3 className="mb-4 text-lg font-bold text-ink">ثبت نظر یا پرسش جدید</h3>

        {success ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-5 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white font-bold">
                ✓
              </span>
              <div>
                <p className="font-bold">دیدگاه شما با موفقیت ثبت شد!</p>
                <p className="text-sm mt-0.5 opacity-90">
                  سپاس از همراهی شما. نظر شما در صفحه نمایش داده خواهد شد.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSuccess(false)}
              className="mt-4 text-xs font-semibold text-emerald-800 underline hover:no-underline dark:text-emerald-300"
            >
              ثبت یک نظر دیگر
            </button>
          </div>
        ) : (
          <form action={handleSubmit} className="space-y-5">
            <input type="hidden" name="guideSlug" value={slug} />
            <input type="hidden" name="rating" value={rating ?? ""} />

            {/* Interactive Star Rating */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-ink">
                  امتیاز شما به این راهنما (اختیاری)
                </label>
                {shownRating && (
                  <span className="text-xs text-brand font-medium">
                    {RATING_LABELS[shownRating] ?? ""}
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center gap-1.5" dir="ltr">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${toPersianDigits(String(star))} از ۵ ستاره`}
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    className="group rounded p-1 transition-transform hover:scale-110 focus:outline-none"
                  >
                    <span
                      className={`text-2xl transition-colors ${
                        shownRating && star <= shownRating
                          ? "text-amber-500 drop-shadow-sm"
                          : "text-neutral-300 dark:text-neutral-700"
                      }`}
                    >
                      ★
                    </span>
                  </button>
                ))}
                {rating !== null && (
                  <button
                    type="button"
                    onClick={() => setRating(null)}
                    className="ms-2 text-xs text-muted hover:text-ink hover:underline"
                  >
                    بدون امتیاز
                  </button>
                )}
              </div>
            </div>

            {/* Author Inputs Grid */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="guide-author-name"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  نام و نام خانوادگی <span className="text-danger">*</span>
                </label>
                <input
                  id="guide-author-name"
                  name="authorName"
                  type="text"
                  required
                  placeholder="مثال: علیرضا محمدی"
                  className="w-full rounded-xl border border-line bg-surface-sunken/40 px-3.5 py-2.5 text-sm transition focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              <div>
                <label
                  htmlFor="guide-author-contact"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  شماره موبایل یا ایمیل{" "}
                  <span className="text-xs text-muted">(اختیاری - محرمانه)</span>
                </label>
                <input
                  id="guide-author-contact"
                  name="authorContact"
                  type="text"
                  dir="ltr"
                  placeholder="۰۹۱۲... یا email@example.com"
                  className="w-full rounded-xl border border-line bg-surface-sunken/40 px-3.5 py-2.5 text-sm text-right transition focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            {/* Comment Textarea */}
            <div>
              <label
                htmlFor="guide-content"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                متن نظر، دیدگاه یا پرسش شما <span className="text-danger">*</span>
              </label>
              <textarea
                id="guide-content"
                name="content"
                rows={4}
                required
                placeholder="نکته، تجربه عملی پخت یا سوال خود را اینجا بنویسید..."
                className="w-full rounded-xl border border-line bg-surface-sunken/40 px-3.5 py-2.5 text-sm leading-relaxed transition focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            {error && (
              <div className="rounded-lg bg-danger/10 px-4 py-2.5 text-sm font-medium text-danger">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>در حال ارسال...</span>
                  </>
                ) : (
                  <span>ثبت و ارسال دیدگاه</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* List of Existing Comments */}
      <div className="space-y-4">
        {initialComments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line p-8 text-center">
            <span className="text-3xl">💬</span>
            <p className="mt-2 font-medium text-ink">
              هنوز نظری برای این راهنما ثبت نشده است.
            </p>
            <p className="mt-1 text-sm text-muted">
              اولین نفری باشید که تجربه یا پرسش خود را درباره این موضوع با دیگران به اشتراک می‌گذارد.
            </p>
          </div>
        ) : (
          initialComments.map((comment) => (
            <article
              key={comment.id}
              className="rounded-2xl border border-line/60 bg-surface p-5 shadow-xs transition hover:border-line"
            >
              <header className="mb-3 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/10 font-bold text-brand">
                    {comment.authorName.charAt(0) || "ک"}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-ink">{comment.authorName}</h4>
                    <time
                      dateTime={comment.createdAt.toISOString()}
                      className="text-xs text-muted"
                    >
                      {formatJalali(comment.createdAt, { style: "long" })}
                    </time>
                  </div>
                </div>

                {comment.rating && (
                  <span
                    dir="ltr"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-amber-500"
                    aria-label={`${toPersianDigits(String(comment.rating))} ستاره`}
                  >
                    {"★".repeat(comment.rating)}
                    <span className="text-line">{"★".repeat(5 - comment.rating)}</span>
                  </span>
                )}
              </header>

              <p className="whitespace-pre-line text-sm leading-relaxed text-ink/90 ps-13">
                {comment.content}
              </p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
