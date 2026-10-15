import type { Metadata } from "next";
import { listVarietyCards } from "../modules/catalog/queries";
import { HarvestBadge, Price } from "../components/primitives";
import { JsonLd } from "../components/JsonLd";
import { graphLd, OPEN_GRAPH_BASE, organizationLd, SITE_NAME_FA, websiteLd } from "../modules/seo/structured-data";
import { SITE_URL } from "../globals/site";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const names = (await listVarietyCards()).map(({ variety }) => variety.nameFa);
  const listed = names.length > 0 ? `${names.join("، ")} — ` : "";
  const description = `انواع برنج ایرانی — ${listed}با شناسنامه محموله: خاستگاه، سال برداشت و قیمت شفاف هر کیلوگرم.`;
  const title = "خرید برنج ایرانی درجه یک، مستقیم از کارخانه";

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
  const allCards = await listVarietyCards();

  // Filter based on search query or category tabs
  const cards = allCards.filter(({ variety }) => {
    if (params.search) {
      const q = params.search.trim().toLowerCase();
      const matchName = variety.nameFa.toLowerCase().includes(q);
      const matchSummary = variety.summaryFa?.toLowerCase().includes(q);
      if (!matchName && !matchSummary) return false;
    }
    if (params.grain === "tarom") {
      return variety.nameFa.includes("طارم") || variety.nameFa.includes("هاشمی");
    }
    if (params.grain === "domsiah") {
      return variety.nameFa.includes("دمسیاه");
    }
    if (params.grain === "broken") {
      return (
        variety.nameFa.includes("شکسته") ||
        variety.nameFa.includes("لاشه") ||
        variety.nameFa.includes("نیم") ||
        variety.nameFa.includes("فجر")
      );
    }
    return true;
  });

  return (
    <>
      <JsonLd data={graphLd([organizationLd(SITE_URL), websiteLd(SITE_URL)])} />

      {/* Catalog Header Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-brand-strong sm:text-3xl">
            <span>🌾</span>
            <span>ارقام برنج اصیل ایرانی</span>
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            عرضه مستقیم از شالیکوبی‌های فریدونکنار و گیلان با ضمانت ری، عطر و شناسنامه آزمایشگاهی
          </p>
        </div>

        {params.search || params.grain ? (
          <a
            href="/"
            className="btn-press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted hover:border-brand hover:text-brand"
          >
            <span>نمایش همه ارقام</span>
            <span>✕</span>
          </a>
        ) : (
          <div className="hidden sm:flex items-center gap-2 rounded-full border border-accent/30 bg-accent/5 px-3 py-1 text-xs font-semibold text-accent">
            <span>🛡️</span>
            <span>ضمانت ۱۰ روزه بازگشت وجه</span>
          </div>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-12 text-center shadow-xs">
          <p className="text-base font-semibold text-ink">محصولی با این مشخصات یافت نشد.</p>
          <p className="mt-1 text-xs text-muted">لطفاً عبارت دیگری را جستجو کنید یا همه محصولات را ببینید.</p>
          <a
            href="/"
            className="btn-press mt-4 inline-block rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
          >
            مشاهده همه ارقام
          </a>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ variety, fromPricePerKgRial, latestHarvestYear, inStock }) => (
            <li key={variety.id} className="h-full">
              <a
                href={`/rice/${variety.slug}`}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line/80 bg-surface shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-1 hover:border-accent hover:shadow-[var(--shadow-luxury)]"
              >
                {/* Hero Product Image */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-sunken">
                  {variety.heroImageUrl ? (
                    <img
                      src={variety.heroImageUrl}
                      alt={variety.nameFa}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-4xl text-brand/20">🌾</div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/10 opacity-60" />

                  <div className="absolute start-3 top-3">
                    {latestHarvestYear !== null && <HarvestBadge harvestYear={latestHarvestYear} />}
                  </div>

                  <div className="absolute end-3 top-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface/90 backdrop-blur-xs px-2.5 py-1 text-[11px] font-semibold text-brand shadow-xs">
                      <span>⭐</span>
                      <span>عطر و پخت تضمینی</span>
                    </span>
                  </div>
                </div>

                {/* Card Content */}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-bold text-ink transition-colors group-hover:text-brand-strong">
                      {variety.nameFa}
                    </h2>
                    <span className="text-[11px] font-medium text-muted">
                      {variety.grainType === "long" ? "دانه بلند" : "دانه متوسط"}
                    </span>
                  </div>

                  {variety.summaryFa && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">
                      {variety.summaryFa}
                    </p>
                  )}

                  {/* Quality Badges */}
                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-md bg-surface-sunken px-2 py-0.5 text-ink/80 font-medium">
                      ✓ ۱۰۰٪ خالص بدون مخلوط
                    </span>
                    <span className="rounded-md bg-surface-sunken px-2 py-0.5 text-ink/80 font-medium">
                      ✓ کیسه‌های ۵ و ۱۰ کیلویی
                    </span>
                  </div>

                  {/* Price & Action */}
                  <div className="mt-auto border-t border-line/60 pt-4 flex items-center justify-between">
                    <div>
                      <span className="block text-[10px] text-muted">شروع قیمت هر کیلوگرم:</span>
                      {inStock && fromPricePerKgRial !== null ? (
                        <Price
                          amountRial={fromPricePerKgRial}
                          className="text-base font-extrabold text-brand-strong"
                        />
                      ) : (
                        <span className="text-xs font-semibold text-danger">ناموجود در انبار</span>
                      )}
                    </div>

                    <span className="btn-press inline-flex items-center gap-1 rounded-full bg-surface-sunken px-3.5 py-1.5 text-xs font-bold text-brand transition-colors group-hover:bg-brand group-hover:text-white">
                      <span>انتخاب کیسه</span>
                      <span className="text-[10px]">←</span>
                    </span>
                  </div>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
