import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { JsonLd } from "../../../components/JsonLd";
import { FaqAccordion } from "../../../components/FaqAccordion";
import { VarietyCardGrid } from "../../../components/VarietyCardGrid";
import { SITE_URL } from "../../../globals/site";
import { listGuideArticles, getGuideArticleBySlug } from "../../../modules/help/content";
import { buildGuideFaqs, matchVarietiesForGuide } from "../../../modules/help/product-bridge";
import { listVarietyCards } from "../../../modules/catalog/queries";
import { breadcrumbLd, faqPageLd, OPEN_GRAPH_BASE, SITE_NAME_FA } from "../../../modules/seo/structured-data";
import { listGuideComments, getGuideCommentSummary } from "../../../modules/comments/guide-comments";
import { ProductGallery } from "../../../components/ProductGallery";
import { GuideCommentSection } from "./GuideCommentSection";

interface PageProps {
  params: Promise<{ slug: string }>;
}

const LEGACY_GUIDE_REDIRECTS: Record<string, string> = {
  "shipping-and-delivery": "/guides/shipping-methods-and-pickup",
  "storing-rice": "/guides/complete-iranian-rice-guide",
  "cooking-rice": "/guides/complete-iranian-rice-guide",
  "choosing-rice": "/guides/complete-iranian-rice-guide",
  "rice-passport": "/guides/complete-iranian-rice-guide",
  "ordering-and-payment": "/guides/complete-iranian-rice-guide",
  "returns-and-refunds": "/guides/shipping-methods-and-pickup",
  "login-and-account": "/support",
};

export const dynamic = "force-dynamic";
export const dynamicParams = true;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const redirectTarget = LEGACY_GUIDE_REDIRECTS[slug];
  if (redirectTarget) permanentRedirect(redirectTarget);
  const article = await getGuideArticleBySlug(slug);
  if (!article) notFound();
  return {
    title: article.title,
    description: article.summary,
    alternates: { canonical: `/guides/${article.slug}` },
    openGraph: { ...OPEN_GRAPH_BASE, type: "article", title: article.title, description: article.summary, url: `/guides/${article.slug}` },
  };
}

export default async function GuidePage({ params }: PageProps) {
  const { slug } = await params;
  const redirectTarget = LEGACY_GUIDE_REDIRECTS[slug];
  if (redirectTarget) permanentRedirect(redirectTarget);
  const article = await getGuideArticleBySlug(slug);
  if (!article) notFound();
  const [comments, summary, allCards] = await Promise.all([
    listGuideComments(article.slug),
    getGuideCommentSummary(article.slug),
    listVarietyCards().catch(() => []),
  ]);
  const related = (await Promise.all(article.relatedSlugs.map(getGuideArticleBySlug))).filter((item): item is NonNullable<typeof item> => item !== undefined);

  const recommendedCards = matchVarietiesForGuide(article, allCards, 3);
  const topRecommendation = recommendedCards[0];
  const guideFaqs = buildGuideFaqs(article);
  const guideFaqLd = faqPageLd(guideFaqs);

  return (
    <div>
      <JsonLd data={breadcrumbLd(SITE_URL, [
        { name: "از دست", path: "/" },
        { name: "راهنما", path: "/guides" },
        { name: article.title, path: `/guides/${article.slug}` },
      ])} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "Article",
        headline: article.title,
        description: article.summary,
        inLanguage: "fa-IR",
        url: `${SITE_URL}/guides/${article.slug}`,
        mainEntityOfPage: `${SITE_URL}/guides/${article.slug}`,
        publisher: { "@type": "Organization", name: SITE_NAME_FA, url: SITE_URL },
      }} />
      {guideFaqLd && <JsonLd data={guideFaqLd} />}

      <nav aria-label="مسیر صفحه" className="mb-6 flex flex-wrap gap-2 text-sm text-muted">
        <a href="/" className="text-brand hover:underline">از دست</a>
        <span aria-hidden="true">/</span>
        <a href="/guides" className="text-brand hover:underline">راهنما</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{article.title}</span>
      </nav>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <article>
          <header className="mb-8 border-b border-line pb-6">
            <p className="mb-2 text-sm font-medium text-brand">{article.category}</p>
            <h1 className="text-3xl font-bold">{article.title}</h1>
            <p className="mt-3 text-muted">{article.summary}</p>
          </header>

          {(article.heroImageUrl || (article.galleryImageUrls && article.galleryImageUrls.length > 0)) && (
            <ProductGallery
              title={article.title}
              heroImageUrl={article.heroImageUrl ?? null}
              galleryImageUrls={article.galleryImageUrls as string[] ?? []}
            />
          )}

          <div className="space-y-8">
            {article.sections.map((section, index) => (
              <section key={section.heading} id={`section-${index + 1}`} className="scroll-mt-6">
                <h2 className="mb-3 text-xl font-semibold">{section.heading}</h2>
                <div className="space-y-3">
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
                {section.bullets && (
                  <ul className="mt-3 list-disc space-y-2 ps-5">
                    {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Content -> Commerce Bridge */}
          {recommendedCards.length > 0 && (
            <section className="mt-12 rounded-2xl border border-brand/25 bg-brand/5 p-6 sm:p-7">
              <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-ink">
                    🌾 برنج‌های اصیل پیشنهادی متناسب با این راهنما
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    عرضه مستقیم از شالیکوبی با شناسنامه محموله، امکان خرید بسته نمونه آزمایشی و ۱۰ روز ضمانت بازگشت پخت
                  </p>
                </div>
                <a href="/" className="text-xs font-bold text-brand hover:underline">
                  مشاهده تمام ارقام ←
                </a>
              </div>
              <VarietyCardGrid cards={recommendedCards} />
            </section>
          )}

          {/* Visible FAQ matching FAQPage JSON-LD */}
          <FaqAccordion title="پرسش‌های متداول این راهنما" faqs={guideFaqs} className="mt-10" />

          <GuideCommentSection
            slug={article.slug}
            guideTitle={article.title}
            initialComments={comments}
            summary={summary}
          />
        </article>

        <aside className="space-y-5 lg:sticky lg:top-6">
          <nav aria-label="در این راهنما" className="rounded-lg border border-line bg-surface p-5">
            <h2 className="mb-3 font-semibold">در این راهنما</h2>
            <ul className="space-y-3 text-sm">
              {article.sections.map((section, index) => (
                <li key={section.heading}><a href={`#section-${index + 1}`} className="text-brand hover:underline">{section.heading}</a></li>
              ))}
            </ul>
          </nav>

          {topRecommendation && (
            <div className="rounded-xl border border-accent/40 bg-surface p-5 shadow-2xs">
              <p className="text-[11px] font-bold text-accent mb-1">پیشنهاد ویژه از دست</p>
              <h2 className="text-sm font-bold text-ink">{topRecommendation.variety.nameFa}</h2>
              {topRecommendation.variety.summaryFa && (
                <p className="mt-1.5 line-clamp-2 text-xs text-muted">{topRecommendation.variety.summaryFa}</p>
              )}
              <a
                href={`/rice/${topRecommendation.variety.slug}`}
                className="btn-press mt-3 inline-flex w-full items-center justify-center rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white hover:bg-brand-strong"
              >
                مشاهده قیمت و سفارش ←
              </a>
            </div>
          )}

          <div className="rounded-lg border border-line bg-surface-sunken p-5">
            <h2 className="font-semibold">پرسشی درباره سفارش دارید؟</h2>
            <a href="/support" className="mt-3 inline-block text-sm font-medium text-brand hover:underline">مراجعه به پشتیبانی ←</a>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mt-12 border-t border-line pt-6">
          <h2 className="mb-4 text-xl font-semibold">راهنماهای مرتبط</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {related.map((item) => (
              <li key={item.slug}>
                <a href={`/guides/${item.slug}`} className="block h-full rounded-lg border border-line bg-surface p-4 hover:border-brand">
                  <h3 className="font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm text-muted">{item.summary}</p>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
