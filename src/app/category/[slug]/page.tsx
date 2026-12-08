import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listVarietyCards } from "../../../modules/catalog/queries";
import { getRiceCategoryBySlug, RICE_CATEGORIES } from "../../../modules/catalog/categories";
import { withRicePrefix } from "../../../modules/catalog/torob-pack";
import { listGuideArticles } from "../../../modules/help/content";
import { JsonLd } from "../../../components/JsonLd";
import { VarietyCardGrid } from "../../../components/VarietyCardGrid";
import { FaqAccordion } from "../../../components/FaqAccordion";
import {
  breadcrumbLd,
  collectionItemListLd,
  faqPageLd,
  OPEN_GRAPH_BASE,
  SITE_NAME_FA,
} from "../../../modules/seo/structured-data";
import { SITE_URL } from "../../../globals/site";

export const revalidate = 300;

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

async function safePaymentSettings() {
  try {
    const { getStorePaymentSettings } = await import("../../../modules/settings/store-settings");
    return await getStorePaymentSettings();
  } catch {
    return null;
  }
}

async function safeGuideArticles() {
  try {
    return await listGuideArticles();
  } catch {
    return [];
  }
}

export async function generateStaticParams() {
  return RICE_CATEGORIES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const cat = getRiceCategoryBySlug(slug);
  if (!cat) return { title: "دسته‌بندی یافت نشد", robots: { index: false } };

  return {
    title: { absolute: `${cat.seoTitle} | ${SITE_NAME_FA}` },
    description: cat.metaDescription,
    keywords: [...cat.keywords],
    alternates: { canonical: `/category/${cat.slug}` },
    robots: { index: true, follow: true },
    openGraph: {
      ...OPEN_GRAPH_BASE,
      title: cat.seoTitle,
      description: cat.metaDescription,
      url: `/category/${cat.slug}`,
    },
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const category = getRiceCategoryBySlug(slug);
  if (!category) notFound();

  const [allCards, paymentSettings, allArticles] = await Promise.all([
    listVarietyCards(),
    safePaymentSettings(),
    safeGuideArticles(),
  ]);

  const matchedCards = allCards.filter((card) => category.matches(card));
  const fallbackCards = matchedCards.length === 0 ? allCards.filter((c) => c.inStock).slice(0, 6) : [];
  const relatedGuides = category.recommendedGuideSlugs
    .map((gSlug) => allArticles.find((a) => a.slug === gSlug))
    .filter((a): a is NonNullable<typeof a> => a !== undefined);

  const faqLd = faqPageLd(category.faqs);
  const collectionLd = collectionItemListLd({
    siteUrl: SITE_URL,
    name: category.seoTitle,
    description: category.metaDescription,
    path: `/category/${category.slug}`,
    items: (matchedCards.length > 0 ? matchedCards : fallbackCards).map((c) => ({
      name: withRicePrefix(c.variety.nameFa),
      path: `/rice/${c.variety.slug}`,
      imageUrl: c.variety.heroImageUrl,
    })),
  });

  return (
    <div className="space-y-8">
      <JsonLd
        data={breadcrumbLd(SITE_URL, [
          { name: "انواع برنج", path: "/" },
          { name: category.navLabel, path: `/category/${category.slug}` },
        ])}
      />
      <JsonLd data={collectionLd} />
      {faqLd && <JsonLd data={faqLd} />}

      <nav aria-label="مسیر صفحه" className="text-xs sm:text-sm text-muted">
        <a href="/" className="hover:text-brand">
          انواع برنج ایرانی
        </a>
        <span className="px-2">/</span>
        <span aria-current="page" className="font-semibold text-ink">
          {category.navLabel}
        </span>
      </nav>

      {/* SEO Hero Header */}
      <header className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand-strong mb-3">
              <span>{category.icon}</span>
              <span>عرضه مستقیم با شناسنامه آزمایشگاهی محموله</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
              {category.h1}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-muted">{category.leadFa}</p>
          </div>
          <a
            href="/"
            className="btn-press rounded-full border border-line bg-surface-sunken px-4 py-2 text-xs font-semibold text-ink hover:border-brand hover:text-brand"
          >
            مشاهده همه دسته‌بندی‌ها ←
          </a>
        </div>
      </header>

      {/* Matching Products Grid */}
      {matchedCards.length > 0 ? (
        <section aria-label={`محصولات ${category.navLabel}`}>
          <VarietyCardGrid cards={matchedCards} paymentSettings={paymentSettings} />
        </section>
      ) : (
        <section className="space-y-6">
          <div className="rounded-2xl border border-accent/40 bg-accent/5 p-6 text-center">
            <p className="text-sm font-bold text-ink">
              در حال حاضر محموله فعالی در دسته «{category.navLabel}» برای فروش ثبت نشده است.
            </p>
            <p className="mt-1.5 text-xs text-muted">
              محموله‌های جدید بلافاصله پس از سورتینگ و آزمون آزمایشگاهی به این صفحه اضافه می‌شوند. در ادامه سایر ارقام آماده ارسال امروز را مشاهده کنید:
            </p>
          </div>
          {fallbackCards.length > 0 && (
            <div>
              <h2 className="mb-4 text-lg font-bold text-ink">سایر ارقام موجود در انبار امروز</h2>
              <VarietyCardGrid cards={fallbackCards} paymentSettings={paymentSettings} />
            </div>
          )}
        </section>
      )}

      {/* Buying Guide Prose for Organic SEO */}
      <section className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
        <h2 className="mb-3 text-lg sm:text-xl font-bold text-ink">
          راهنمای تخصصی شناخت و خرید {category.navLabel}
        </h2>
        <div className="space-y-3 text-sm leading-[var(--leading-fa)] text-muted">
          {category.buyingGuideParagraphs.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>

        {/* Sister categories cross-links */}
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line/60 pt-4 text-xs">
          <span className="font-bold text-ink">دسته‌بندی‌های دیگر:</span>
          {RICE_CATEGORIES.filter((c) => c.slug !== category.slug).map((other) => (
            <a
              key={other.slug}
              href={`/category/${other.slug}`}
              className="rounded-full border border-line bg-surface-sunken px-3 py-1 font-medium text-ink hover:border-brand hover:text-brand"
            >
              {other.icon} {other.navLabel}
            </a>
          ))}
        </div>
      </section>

      {/* Related Guides */}
      {relatedGuides.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold text-ink">مقالات تخصصی مرتبط</h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {relatedGuides.map((article) => (
              <li key={article.slug}>
                <a
                  href={`/guides/${article.slug}`}
                  className="flex h-full flex-col justify-between rounded-2xl border border-line/70 bg-surface p-5 shadow-2xs transition hover:border-brand"
                >
                  <div>
                    <span className="text-[11px] font-semibold text-brand">{article.category}</span>
                    <h3 className="mt-1 text-sm font-bold text-ink">{article.title}</h3>
                    <p className="mt-2 line-clamp-2 text-xs text-muted">{article.summary}</p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-brand">مطالعه راهنما ←</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Visible Category FAQ Accordion (matches FAQPage JSON-LD 1:1) */}
      <FaqAccordion title={`سوالات متداول درباره ${category.navLabel}`} faqs={category.faqs} />
    </div>
  );
}
