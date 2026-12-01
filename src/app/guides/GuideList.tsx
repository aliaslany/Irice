"use client";

import { useState } from "react";
import type { GuideArticle } from "../../modules/help/content";

function normalizeSearch(value: string): string {
  return value.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\s]+/g, " ").trim().toLocaleLowerCase("fa-IR");
}

export function GuideList({ articles }: { articles: readonly GuideArticle[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const categories = [...new Set(articles.map((article) => article.category))];
  const terms = normalizeSearch(query).split(" ").filter(Boolean);
  const filtered = articles.filter((article) => {
    if (category && article.category !== category) return false;
    const text = normalizeSearch([
      article.title,
      article.summary,
      article.category,
      ...article.sections.flatMap((section) => [section.heading, ...section.paragraphs, ...(section.bullets ?? [])]),
    ].join(" "));
    return terms.every((term) => text.includes(term));
  });

  return (
    <section aria-label="جست‌وجوی راهنماها">
      <label htmlFor="guide-search" className="mb-2 block text-sm font-medium">دنبال چه موضوعی هستید؟</label>
      <input
        id="guide-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="مثلاً: پخت برنج، هزینه ارسال یا مرجوعی"
        className="w-full rounded-md border border-line bg-surface px-4 py-3 text-base"
      />

      <div className="mt-4 flex flex-wrap gap-2" aria-label="موضوع راهنما">
        {[null, ...categories].map((item) => (
          <button
            key={item ?? "all"}
            type="button"
            aria-pressed={category === item}
            onClick={() => setCategory(item)}
            className={`rounded-full border px-4 py-1.5 text-sm ${category === item ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink hover:border-brand"}`}
          >
            {item ?? "همه موضوع‌ها"}
          </button>
        ))}
      </div>

      <p role="status" className="mb-4 mt-5 text-sm text-muted">
        {filtered.length.toLocaleString("fa-IR")} راهنما
      </p>

      {filtered.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filtered.map((article) => (
            <li key={article.slug}>
              <a href={`/guides/${article.slug}`} className="flex h-full flex-col rounded-lg border border-line bg-surface p-5 shadow-[var(--shadow-card)] transition hover:border-brand">
                {article.heroImageUrl && (
                  <div className="mb-3 overflow-hidden rounded-md aspect-16/9 bg-surface-sunken">
                    <img
                      src={article.heroImageUrl}
                      alt={article.title}
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                      loading="lazy"
                    />
                  </div>
                )}
                <span className="mb-3 text-xs font-medium text-brand">{article.category}</span>
                <h2 className="text-xl font-semibold">{article.title}</h2>
                <p className="mt-2 text-sm text-muted">{article.summary}</p>
                <span className="mt-auto pt-4 text-sm font-medium text-brand">مطالعه راهنما ←</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-lg border border-line bg-surface p-6">
          <p className="font-medium">راهنمایی با این جست‌وجو پیدا نشد.</p>
          <p className="mt-2 text-sm text-muted">عبارت کوتاه‌تری بنویسید یا همه موضوع‌ها را ببینید.</p>
          <button type="button" onClick={() => { setQuery(""); setCategory(null); }} className="mt-4 text-sm font-medium text-brand hover:underline">
            نمایش همه راهنماها
          </button>
        </div>
      )}
    </section>
  );
}
