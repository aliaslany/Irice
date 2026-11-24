import type { Metadata } from "next";
import { listVarietyCards, getPublishedHomeGallery } from "../modules/catalog/queries";
import { Price, Weight } from "../components/primitives";
import { toPersianDigits } from "../globals/digits";
import { JsonLd } from "../components/JsonLd";
import { graphLd, grainTypeLabel, OPEN_GRAPH_BASE, organizationLd, SITE_NAME_FA, websiteLd } from "../modules/seo/structured-data";
import { SITE_URL } from "../globals/site";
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
    if (params.cycle === "second") {
      return variety.nameFa.includes("دوم") || (variety.summaryFa?.includes("دوم") ?? false);
    }
    return true;
  });

  return (
    <>
      <JsonLd data={graphLd([organizationLd(SITE_URL), websiteLd(SITE_URL)])} />

      {/* Conceptual Catalog Introduction - Minimal, dignified and calm */}
      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-4 border-b border-line/70 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            ارقام اصیل برنج ایرانی
          </h1>
          <p className="mt-1.5 text-xs text-muted sm:text-sm">
            محصول مستقیم از شالیکوبی با شناسنامه اختصاصی خاستگاه، درصد خلوص و آزمون پخت.
          </p>
        </div>

        {params.search || params.grain || params.cycle ? (
          <a
            href="/"
            className="btn-press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted hover:border-brand hover:text-brand"
          >
            <span>نمایش همه ارقام</span>
            <span className="text-[10px]">✕</span>
          </a>
        ) : null}
      </div>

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
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ variety, fromPricePerKgRial, minPackPriceRial, maxPackPriceRial, availablePackSizesG, latestHarvestYear, inStock }) => {
            const inst = paymentSettings?.installments;
            const referencePackPrice = maxPackPriceRial ?? minPackPriceRial;
            const qualifiesInstallment = Boolean(
              inst?.enabled &&
              inStock &&
              referencePackPrice !== null &&
              (inst.minAmountRial == null || referencePackPrice >= inst.minAmountRial) &&
              (inst.maxAmountRial == null || referencePackPrice <= inst.maxAmountRial)
            );
            return (
            <li key={variety.id} className="h-full">
              <a
                href={`/rice/${variety.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line/70 bg-surface shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-1 hover:border-accent/70 hover:shadow-[var(--shadow-luxury)]"
              >
                {/* Pristine, Uncluttered Product Image */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-sunken">
                  {variety.heroImageUrl ? (
                    <img
                      src={variety.heroImageUrl}
                      alt={variety.nameFa}
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-4xl text-muted/30">
                      🌾
                    </div>
                  )}
                </div>

                {/* Conceptual Card Body */}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-lg font-bold text-ink transition-colors group-hover:text-brand-strong">
                      {variety.nameFa}
                    </h2>
                    <span className="text-[11px] text-muted">
                      {grainTypeLabel(variety.grainType)}
                    </span>
                  </div>

                  {/* Clean contextual meta */}
                  <div className="mt-1 text-[11px] text-muted">
                    {latestHarvestYear ? `برداشت ${toPersianDigits(String(latestHarvestYear))}` : "برداشت تازه"}
                    {variety.isImported ? " · وارداتی" : " · محصول شمال ایران"}
                  </div>

                  {variety.summaryFa && (
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted">
                      {variety.summaryFa}
                    </p>
                  )}

                  {/* Available Bag Sizes Badges */}
                  {availablePackSizesG && availablePackSizesG.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-muted">بسته‌ها:</span>
                      {availablePackSizesG.map((sizeG) => {
                        const isSample = sizeG < 1000;
                        return (
                          <span
                            key={sizeG}
                            className={`rounded-md border px-2 py-0.5 text-[10px] ${
                              isSample
                                ? "border-accent/40 bg-accent/10 font-bold text-accent"
                                : "border-line/70 bg-surface-sunken/80 font-medium text-ink"
                            }`}
                          >
                            {isSample && "نمونه "}<Weight valueG={sizeG} />
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Price & Calm Action Link */}
                  <div className="mt-auto border-t border-line/50 pt-4 flex items-center justify-between">
                    <div>
                      {inStock && fromPricePerKgRial !== null ? (
                        <>
                          {minPackPriceRial !== null && availablePackSizesG && availablePackSizesG.length > 0 ? (
                            <div className="flex items-baseline gap-1">
                              <span className="text-[10px] text-muted">شروع از:</span>
                              <Price amountRial={minPackPriceRial} className="text-base font-extrabold text-brand-strong" />
                            </div>
                          ) : (
                            <Price
                              amountRial={fromPricePerKgRial}
                              className="text-base font-extrabold text-brand-strong"
                            />
                          )}
                          <span className="block text-[10px] text-muted">
                            هر کیلو <Price amountRial={fromPricePerKgRial} />
                          </span>
                          {qualifiesInstallment && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 border border-sky-200/80">
                              💳 اقساطی ۴ قسطه
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-xs font-semibold text-danger">اتمام موجودی</span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand transition-transform group-hover:-translate-x-1">
                      <span>مشاهده و انتخاب</span>
                      <span className="text-[11px]">←</span>
                    </span>
                  </div>
                </div>
              </a>
            </li>
            );
          })}
        </ul>
      )}

      {galleryItems && galleryItems.length > 0 && (
        <div className="-mx-4 -mb-12 mt-16 sm:-mx-6 lg:-mx-8">
          <HomeGallerySection items={galleryItems} />
        </div>
      )}
    </>
  );
}
