import type { Metadata } from "next";
import { listVarietyCards, getPublishedHomeGallery } from "../modules/catalog/queries";
import { categorySlugFromQuery, getRiceCategoryBySlug, RICE_CATEGORIES } from "../modules/catalog/categories";
import { JsonLd } from "../components/JsonLd";
import { VarietyCardGrid } from "../components/VarietyCardGrid";
import { WholesaleSection } from "../components/WholesaleSection";
import { SUPPORT_CONTACTS } from "../modules/support/contacts";
import { graphLd, OPEN_GRAPH_BASE, organizationLd, SITE_NAME_FA, websiteLd } from "../modules/seo/structured-data";
import { SITE_URL } from "../globals/site";
import { BuyingGuideSection } from "../components/BuyingGuideSection";
import { HomeGallerySection } from "../components/HomeGallerySection";

export const revalidate = 300;

async function safePaymentSettings() {
  try {
    const { getStorePaymentSettings } = await import("../modules/settings/store-settings");
    return await getStorePaymentSettings();
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const names = (await listVarietyCards()).map(({ variety }) => variety.nameFa);
  const listed = names.length > 0 ? `${names.join("، ")} — ` : "";
  const description = `ارقام اصیل برنج ایرانی — ${listed}با شناسنامه محموله، خاستگاه مشخص و قیمت شفاف هر کیلوگرم.`;
  const title = "خرید برنج اصیل ایرانی با شناسنامه آزمایشگاهی";

  return {
    title: { absolute: `${title} | ${SITE_NAME_FA}` },
    description,
    keywords: names.flatMap((name) => [`برنج ${name}`, `خرید برنج ${name}`]),
    alternates: { canonical: "/" },
    openGraph: { ...OPEN_GRAPH_BASE, title, description, url: "/" },
  };
}

interface HomePageProps {
  searchParams?: Promise<{ search?: string; grain?: string; cycle?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = searchParams ? await searchParams : {};
  const [allCards, galleryItems, paymentSettings] = await Promise.all([
    listVarietyCards(),
    getPublishedHomeGallery(),
    safePaymentSettings(),
  ]);

  const queryCategorySlug = categorySlugFromQuery(params);
  const activeQueryCategory = queryCategorySlug ? getRiceCategoryBySlug(queryCategorySlug) : undefined;

  // Filter based on search query or legacy category query params
  const cards = allCards.filter((card) => {
    const { variety } = card;
    if (params.search) {
      const q = params.search.trim().toLowerCase();
      const matchName = variety.nameFa.toLowerCase().includes(q);
      const matchSummary = variety.summaryFa?.toLowerCase().includes(q);
      if (!matchName && !matchSummary) return false;
    }
    if (activeQueryCategory) {
      return activeQueryCategory.matches(card);
    }
    return true;
  });

  return (
    <>
      <JsonLd data={graphLd([organizationLd(SITE_URL), websiteLd(SITE_URL)])} />

      {/* Conceptual Catalog Introduction */}
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4 border-b border-line/70 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            ارقام اصیل برنج ایرانی
          </h1>
          <p className="mt-1.5 text-xs text-muted sm:text-sm">
            محصول مستقیم از شالیکوبی با شناسنامه اختصاصی خاستگاه، درصد خلوص و آزمون پخت.
          </p>
        </div>

        {params.search || params.grain || params.cycle ? (
          <div className="flex flex-wrap items-center gap-2">
            {activeQueryCategory && (
              <a
                href={`/category/${activeQueryCategory.slug}`}
                className="btn-press inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand-strong hover:bg-brand/20"
              >
                <span>{activeQueryCategory.icon}</span>
                <span>صفحه اختصاصی {activeQueryCategory.navLabel} ←</span>
              </a>
            )}
            <a
              href="/"
              className="btn-press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted hover:border-brand hover:text-brand"
            >
              <span>نمایش همه ارقام</span>
              <span className="text-[10px]">✕</span>
            </a>
          </div>
        ) : null}
      </div>

      {/* Direct SEO Category Links Strip */}
      <nav aria-label="دسته‌بندی تخصصی ارقام برنج" className="mb-5 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold text-muted">دسته‌بندی سریع:</span>
        {RICE_CATEGORIES.map((cat) => (
          <a
            key={cat.slug}
            href={`/category/${cat.slug}`}
            className="btn-press inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-surface px-3 py-1.5 font-semibold text-ink shadow-2xs transition hover:border-brand hover:text-brand"
          >
            <span>{cat.icon}</span>
            <span>{cat.navLabel}</span>
          </a>
        ))}
      </nav>

      {/* Partially visible customer buying guide snippet at top of page */}
      <BuyingGuideSection variant="snippet" className="mb-5" />

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-12 text-center shadow-xs">
          <p className="text-sm font-semibold text-ink">محصولی با این مشخصات یافت نشد.</p>
          <p className="mt-1 text-xs text-muted">برای مشاهده کاتالوگ کامل، همه ارقام را انتخاب کنید.</p>
          <a
            href="/"
            className="btn-press mt-4 inline-block rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
          >
            مشاهده همه ارقام
          </a>
        </div>
      ) : (
        <VarietyCardGrid cards={cards} paymentSettings={paymentSettings} />
      )}

      <WholesaleSection
        varieties={allCards.map((c) => ({ slug: c.variety.slug, nameFa: c.variety.nameFa }))}
        supportPhoneFa={SUPPORT_CONTACTS.phonePrimaryFa}
        supportPhoneTel={SUPPORT_CONTACTS.phonePrimaryTel}
        supportEmail={SUPPORT_CONTACTS.email}
      />

      {galleryItems && galleryItems.length > 0 && (
        <div className="-mx-4 -mb-12 mt-8 sm:-mx-6 lg:-mx-8">
          <HomeGallerySection items={galleryItems} />
        </div>
      )}
    </>
  );
}
