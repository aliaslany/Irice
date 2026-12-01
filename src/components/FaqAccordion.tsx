import type { FaqItem } from "../modules/seo/structured-data";

export function FaqAccordion({
  title = "پرسش‌های متداول",
  faqs,
  className = "",
}: {
  title?: string;
  faqs: ReadonlyArray<FaqItem>;
  className?: string;
}) {
  const valid = faqs.filter((f) => f.question.trim() && f.answer.trim());
  if (valid.length === 0) return null;

  return (
    <section className={`rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)] ${className}`}>
      <h2 className="mb-5 text-lg sm:text-xl font-bold text-ink flex items-center gap-2">
        <span>❓</span>
        <span>{title}</span>
      </h2>
      <div className="divide-y divide-line/60">
        {valid.map((item, idx) => (
          <details key={idx} className="group py-3.5 first:pt-0 last:pb-0">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-ink hover:text-brand select-none">
              <span>{item.question}</span>
              <span className="text-xs text-muted transition-transform duration-200 group-open:rotate-180">▼</span>
            </summary>
            <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-muted">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
