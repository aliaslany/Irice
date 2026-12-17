import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import {
  getVarietyBySlug,
  getVarietyRedirectSlug,
  getActiveProductBadges,
  listVarietyCards,
  type LotWithSkus,
  type VarietyCard,
} from "../../../modules/catalog/queries";
import { RICE_CATEGORIES } from "../../../modules/catalog/categories";
import {
  formatTorobProductTitle,
  parsePackSizeParam,
  torobPackUniqueId,
  withRicePrefix,
} from "../../../modules/catalog/torob-pack";
import { isDemoCatalogCode } from "../../../modules/seo/indexing";
import { toPersianDigits } from "../../../globals/digits";
import { Field, HarvestBadge, LotCode, Price, Weight, gradeLabel } from "../../../components/primitives";
import { AddToCartButton } from "../../../components/AddToCartButton";
import { ProductGallery } from "../../../components/ProductGallery";
import { WholesaleProductBanner } from "../../../components/WholesaleSection";
import { SUPPORT_CONTACTS } from "../../../modules/support/contacts";
import { formatJalali } from "../../../globals/date";
import { canReview, getVarietyReviewSummary, listVarietyReviews } from "../../../modules/reviews/reviews";
import {
  breadcrumbLd,
  grainTypeLabel,
  OPEN_GRAPH_BASE,
  productLd,
  varietyKeywords,
  withinMetaLength,
} from "../../../modules/seo/structured-data";
import { JsonLd } from "../../../components/JsonLd";
import { FaqAccordion } from "../../../components/FaqAccordion";
import { AnalyticsTracker } from "../../../components/AnalyticsTracker";
import { pointsForOrder } from "../../../modules/loyalty/points";
import { RETURN_WINDOW_DAYS } from "../../../modules/returns/eligibility";
import { rial } from "../../../globals/money";
import { getCurrentCustomer } from "../../lib/session";
import { ReviewForm } from "./ReviewForm";
import { SITE_URL } from "../../../globals/site";
import { faqPageLd, type FaqItem } from "../../../modules/seo/structured-data";

async function safePaymentSettings() {
  try {
    const { getStorePaymentSettings } = await import("../../../modules/settings/store-settings");
    return await getStorePaymentSettings();
  } catch {
    return null;
  }
}

async function safeOtherVarieties(currentSlug: string): Promise<VarietyCard[]> {
  try {
    if (typeof listVarietyCards !== "function") return [];
    const cards = await listVarietyCards();
    return cards.filter((c) => c.variety.slug !== currentSlug).slice(0, 6);
  } catch {
    return [];
  }
}

export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ pack?: string }>;
}

/** Keep one offer per pack weight, in the same oldest-lot FEFO order used by cart & Torob. */
function dedupeVarietySkus(lots: ReadonlyArray<LotWithSkus>) {
  const seenWeights = new Set<number>();
  return lots
    .flatMap(({ skus }) => skus)
    .filter((sku) => {
      if (seenWeights.has(sku.packSizeG)) return false;
      seenWeights.add(sku.packSizeG);
      return true;
    })
    .sort((a, b) => a.packSizeG - b.packSizeG);
}

async function resolveProduct(slug: string) {
  const detail = await getVarietyBySlug(slug);
  if (detail) return detail;
  const redirectSlug = await getVarietyRedirectSlug(slug);
  if (redirectSlug) permanentRedirect(`/rice/${encodeURIComponent(redirectSlug)}`);
  notFound();
}

function toAbsoluteImageUrl(url: string | null | undefined): string {
  if (!url) return `${SITE_URL}/icon.svg`;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const query = searchParams ? await searchParams : {};
  const detail = await resolveProduct(slug);

  const { variety, lots } = detail;
  const prefixedName = withRicePrefix(variety.nameFa);
  const origin = lots[0]?.lot;
  const originDetail = origin
    ? `${prefixedName} از ${origin.originCity}، برداشت ${toPersianDigits(String(origin.harvestYear))}، با شناسنامه محموله.`
    : null;
  const description = variety.summaryFa
    ? originDetail
      ? withinMetaLength(variety.summaryFa, originDetail)
      : variety.summaryFa
    : (originDetail ?? `${prefixedName} — برنج ایرانی درجه یک.`);
  const title = `خرید ${prefixedName}`;

  const availableSkus = dedupeVarietySkus(lots);
  const requestedPackG = parsePackSizeParam(query.pack);
  const selectedSku =
    requestedPackG !== null ? availableSkus.find((s) => s.packSizeG === requestedPackG) : undefined;

  let torobProductId = String(variety.id);
  let torobProductName = prefixedName;
  let inStock = availableSkus.length > 0;
  let priceToman = inStock ? Math.round(Math.min(...availableSkus.map((s) => s.priceRial)) / 10) : 0;

  if (requestedPackG !== null) {
    torobProductId = torobPackUniqueId(variety.id, requestedPackG);
    torobProductName = formatTorobProductTitle(variety.nameFa, requestedPackG);
    if (selectedSku) {
      inStock = true;
      priceToman = Math.round(selectedSku.priceRial / 10);
    } else {
      inStock = false;
      priceToman = 0;
    }
  }

  const heroImage = variety.heroImageUrl || variety.galleryImageUrls?.[0];
  const fullImageUrl = toAbsoluteImageUrl(heroImage);

  return {
    title,
    description,
    keywords: varietyKeywords(variety, [...new Set(lots.map(({ lot }) => lot.originProvince))]),
    alternates: { canonical: `/rice/${variety.slug}` },
    robots: { index: !isDemoCatalogCode(variety.slug), follow: true },
    openGraph: {
      ...OPEN_GRAPH_BASE,
      title,
      description,
      url: `/rice/${variety.slug}`,
      images: [
        {
          url: fullImageUrl,
          alt: prefixedName,
        },
      ],
    },
    other: {
      product_id: torobProductId,
      product_name: torobProductName,
      product_price: String(priceToman),
      product_old_price: String(priceToman),
      availability: inStock ? "instock" : "outofstock",
      guarantee: "۱۰ روز ضمانت بازگشت و پخت آزدست",
    },
  };
}

export default async function VarietyPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = searchParams ? await searchParams : {};
  const detail = await resolveProduct(slug);

  const { variety, lots } = detail;
  const prefixedName = withRicePrefix(variety.nameFa);
  const lead = lots[0];
  const availableSkus = dedupeVarietySkus(lots);
  const requestedPackG = parsePackSizeParam(query.pack);
  const selectedPackG =
    requestedPackG !== null && availableSkus.some((s) => s.packSizeG === requestedPackG)
      ? requestedPackG
      : null;
  const sampleSku = availableSkus.find((sku) => sku.packSizeG < 1000);
  const standardSkus = availableSkus.filter((sku) => sku.packSizeG >= 1000);
  const largestStandardSku = standardSkus.length > 0 ? standardSkus[standardSkus.length - 1] : null;
  const largestStandardPerKg = largestStandardSku
    ? Math.round((largestStandardSku.priceRial / largestStandardSku.packSizeG) * 1000)
    : null;
  const standardPerKgRates = standardSkus.map((sku) => Math.round((sku.priceRial / sku.packSizeG) * 1000));
  const bestStandardPerKg = standardPerKgRates.length > 0 ? Math.min(...standardPerKgRates) : null;
  const maxStandardPerKg = standardPerKgRates.length > 0 ? Math.max(...standardPerKgRates) : null;

  const [reviewSummary, reviewList, customer, badges, paymentSettings, relatedVarieties] = await Promise.all([
    getVarietyReviewSummary(variety.id),
    listVarietyReviews(variety.id),
    getCurrentCustomer(),
    getActiveProductBadges(),
    safePaymentSettings(),
    safeOtherVarieties(variety.slug),
  ]);
  const matchingCategories = RICE_CATEGORIES.filter((cat) =>
    cat.matches({
      variety,
      fromPricePerKgRial: lead?.lot.pricePerKgRial ?? null,
      minPackPriceRial: availableSkus.length > 0 ? Math.min(...availableSkus.map((s) => s.priceRial)) : null,
      availablePackSizesG: availableSkus.map((s) => s.packSizeG),
      latestHarvestYear: lead?.lot.harvestYear ?? null,
      inStock: availableSkus.length > 0,
    }),
  );
  const canSubmitReview = customer ? await canReview(customer.id, variety.id) : false;
  const minSkuPriceRial = availableSkus.length > 0 ? Math.min(...availableSkus.map((s) => s.priceRial)) : null;

  const packLabelsFa = availableSkus.map((s) =>
    s.packSizeG < 1000
      ? `${toPersianDigits(String(s.packSizeG))} گرم`
      : `${toPersianDigits(String(s.packSizeG / 1000))} کیلوگرم`,
  );
  const productFaqs: FaqItem[] = [
    ...(lead
      ? [
          {
            question: `خاستگاه و سال برداشت ${prefixedName} چیست؟`,
            answer: `محموله فعال این محصول (${lead.lot.code}) از ${lead.lot.originCity} در استان ${lead.lot.originProvince} با سال برداشت ${toPersianDigits(String(lead.lot.harvestYear))} و درجه کیفیت ${gradeLabel(lead.lot.grade)} تهیه شده است.`,
          },
        ]
      : []),
    ...(packLabelsFa.length > 0
      ? [
          {
            question: `${prefixedName} در چه وزن‌هایی عرضه می‌شود؟`,
            answer: `این محصول هم‌اکنون در بسته‌های ${packLabelsFa.join("، ")} قابل سفارش است.${sampleSku ? ` همچنین پک تست پخت خانگی (${toPersianDigits(String(sampleSku.packSizeG))} گرم) برای ارزیابی عطر و ری پیش از خرید کیسه اصلی موجود است.` : ""}`,
          },
        ]
      : []),
    {
      question: `آیا ${prefixedName} شامل ضمانت مرجوعی می‌شود؟`,
      answer: `بله، پس از تحویل سفارش تا ${toPersianDigits(String(RETURN_WINDOW_DAYS))} روز امکان ثبت درخواست مرجوعی در صفحه سفارش برای شما فعال است.`,
    },
  ];
  const productFaqJsonLd = faqPageLd(productFaqs);

  const attributes = Object.entries(variety.attributes ?? {});
  const descriptionParagraphs = (variety.descriptionFa ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <>
      <AnalyticsTracker
        type="view_item"
        item={{
          item_id: variety.slug,
          item_name: prefixedName,
          item_category: "برنج ایرانی",
          price: minSkuPriceRial ?? undefined,
          quantity: 1,
        }}
        valueRial={minSkuPriceRial}
      />
      <JsonLd data={productLd({ siteUrl: SITE_URL, variety, lots, reviewSummary, reviews: reviewList })} />
      {productFaqJsonLd && <JsonLd data={productFaqJsonLd} />}
      <JsonLd
        data={breadcrumbLd(SITE_URL, [
          { name: "انواع برنج", path: "/" },
          { name: prefixedName, path: `/rice/${variety.slug}` },
        ])}
      />

      <nav aria-label="مسیر صفحه" className="mb-6 text-sm text-muted">
        <a href="/" className="hover:text-brand">
          انواع برنج
        </a>
        <span className="px-2">/</span>
        <span aria-current="page">{prefixedName}</span>
      </nav>

      <ProductGallery
        title={prefixedName}
        heroImageUrl={variety.heroImageUrl}
        galleryImageUrls={variety.galleryImageUrls}
      />

      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">{prefixedName}</h1>
          {lead && <HarvestBadge harvestYear={lead.lot.harvestYear} />}
        </div>
        {variety.summaryFa && <p className="mt-3 max-w-2xl text-muted">{variety.summaryFa}</p>}
        {largestStandardSku && largestStandardPerKg !== null && (
          <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-xl border border-brand/25 bg-brand/5 px-3.5 py-2 text-xs">
            <span className="text-muted">
              قیمت اصلی (بر اساس کیسه <Weight valueG={largestStandardSku.packSizeG} />):
            </span>
            <span className="font-extrabold text-brand-strong text-sm">
              هر کیلو <Price amountRial={largestStandardPerKg} />
            </span>
            <span className="text-[11px] text-muted">· تمام بسته‌ها در ادامه قابل انتخاب هستند</span>
          </div>
        )}
      </header>

      {lots.length > 0 && (
        <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-ink">انتخاب وزن کیسه و ثبت سفارش</h2>
                {sampleSku && (
                  <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-bold text-accent">
                    ✨ پک تست پخت خانگی موجود است
                  </span>
                )}
              </div>
              {sampleSku && (
                <p className="mt-1.5 text-xs text-ink/80 leading-relaxed">
                  مطمئن نیستید؟ می‌توانید ابتدا{" "}
                  <strong className="text-accent">
                    پک تست پخت خانگی (<Weight valueG={sampleSku.packSizeG} />)
                  </strong>{" "}
                  را با ارسال پستی کم‌هزینه سفارش دهید و عطر و قدکشیدن برنج را در منزل امتحان کنید.
                </p>
              )}
              <p className="mt-1.5 text-xs text-muted">
                محموله بر اساس موجودی قابل فروش و اولویت برداشت قدیمی‌تر انتخاب می‌شود؛ شناسنامه محموله تخصیص‌یافته همراه سفارش خواهد بود.
              </p>
            </div>
            {lead && (
              <a href={`/lot/${lead.lot.code}`} className="text-xs font-semibold text-brand hover:underline">
                مشاهده شناسنامه و مدارک منتشرشده محموله ({lead.lot.code}) ←
              </a>
            )}
          </div>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {availableSkus.map((sku) => {
                const isSample = sku.packSizeG < 1000;
                const perKg = Math.round((sku.priceRial / sku.packSizeG) * 1000);
                const isFamilyValue = sku.packSizeG >= 10000;
                const isBestValue = Boolean(
                  !isSample &&
                  standardSkus.length > 1 &&
                  bestStandardPerKg !== null &&
                  maxStandardPerKg !== null &&
                  bestStandardPerKg < maxStandardPerKg &&
                  perKg === bestStandardPerKg,
                );
                const savingsPerKg =
                  isBestValue && maxStandardPerKg !== null
                    ? Math.floor((maxStandardPerKg - perKg) / 10) * 10
                    : 0;
                const earnPoints = pointsForOrder(rial(sku.priceRial));
                const inst = paymentSettings?.installments;
                const qualifiesInstallment = Boolean(
                  inst?.enabled &&
                  (inst.minAmountRial == null || sku.priceRial >= inst.minAmountRial) &&
                  (inst.maxAmountRial == null || sku.priceRial <= inst.maxAmountRial),
                );
                const quarterlyRial = qualifiesInstallment ? rial(Math.ceil(sku.priceRial / 4)) : null;

                const isSelectedPack = selectedPackG === sku.packSizeG;

                return (
                  <li
                    key={sku.id}
                    className={`group flex flex-col justify-between rounded-2xl border p-4 sm:p-5 text-center transition-all duration-200 hover:shadow-luxury ${
                      isSelectedPack
                        ? "border-brand bg-brand/5 ring-2 ring-brand/40 shadow-md"
                        : isSample
                          ? "border-accent/70 bg-accent/5 ring-1 ring-accent/30 hover:border-accent hover:bg-accent/10"
                          : isFamilyValue
                            ? "border-brand/40 bg-surface ring-1 ring-brand/15 hover:border-brand shadow-xs"
                            : "border-line/80 bg-surface-sunken/40 hover:border-accent hover:bg-surface"
                    }`}
                  >
                    <div>
                      {isSelectedPack && (
                        <div className="mb-1.5">
                          <span className="inline-block rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                            ✓ وزن انتخاب‌شده
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-center gap-1.5 mb-2">
                        {isSample ? (
                          <span className="inline-block rounded-md bg-accent/20 px-2.5 py-0.5 text-[11px] font-extrabold text-accent">
                            ✨ پک تست پخت خانگی (<Weight valueG={sku.packSizeG} />)
                          </span>
                        ) : isBestValue ? (
                          <span className="inline-block rounded-md bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            💎 کیسه <Weight valueG={sku.packSizeG} /> (اقتصادی‌ترین)
                          </span>
                        ) : isFamilyValue ? (
                          <span className="inline-block rounded-md bg-brand/15 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-strong">
                            کیسه <Weight valueG={sku.packSizeG} />
                          </span>
                        ) : (
                          <span className="inline-block rounded-md bg-brand/10 px-2.5 py-0.5 text-[11px] font-bold text-brand">
                            کیسه <Weight valueG={sku.packSizeG} />
                          </span>
                        )}
                      </div>

                      <div className="mt-2 mb-1">
                        <Price amountRial={sku.priceRial} className="text-xl font-extrabold text-brand-strong" />
                      </div>

                      {isSample ? (
                        <div className="text-[11px] text-muted mb-2">
                          {sku.packagingFeeRial > 0
                            ? "شامل برنج خالص + بسته‌بندی بهداشتی تست"
                            : "بسته کوچک ویژه ارزیابی کیفیت پخت"}
                        </div>
                      ) : (
                        <div className="text-xs text-muted mb-2 flex items-center justify-center gap-1">
                          <span>نرخ هر کیلوگرم:</span>
                          <Price amountRial={perKg} className="font-semibold text-ink" />
                        </div>
                      )}

                      {isBestValue && savingsPerKg >= 10_000 && (
                        <div className="mb-2 text-[10px] font-semibold text-emerald-700">
                          صرفه‌جویی <Price amountRial={savingsPerKg} /> در هر کیلوگرم
                        </div>
                      )}

                      {quarterlyRial !== null && (
                        <div className="mb-2 rounded-lg border border-sky-200 bg-sky-50/70 px-2 py-1 text-[10px] font-semibold text-sky-900">
                          💳 یا ۴ قسط ماهانه <Price amountRial={quarterlyRial} />
                        </div>
                      )}

                      {earnPoints > 0 && (
                        <div className="mb-2 text-[10px] font-medium text-brand">
                          +{toPersianDigits(String(earnPoints))} امتیاز باشگاه مشتریان
                        </div>
                      )}

                      {isSample && (
                        <p className="mb-3 text-[11px] text-accent font-medium leading-tight">
                          مناسب ۲ تا ۳ پیمانه پلو · ارسال پستی با هزینه اندک
                        </p>
                      )}
                    </div>

                    <div className="mt-3 pt-3 border-t border-line/40">
                      <AddToCartButton
                        varietyId={variety.id}
                        varietyName={prefixedName}
                        packSizeG={sku.packSizeG}
                        unitPriceRial={sku.priceRial}
                        varietySlug={variety.slug}
                      />
                    </div>
                  </li>
                );
              })}
          </ul>

          {/* Trust Reassurance Badges Banner (Admin Manageable) */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 border-t border-line/50 pt-5 text-xs text-muted">
            {badges.map((badge) => (
                <div key={badge.id} className="flex items-center gap-2 rounded-xl bg-surface-sunken/40 p-2.5 border border-line/40">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent text-sm">
                    {badge.iconEmoji}
                  </span>
                  <div>
                    <strong className="block text-ink text-xs">{badge.titleFa}:</strong>
                    <span className="text-[11px] text-muted leading-tight">{badge.subtitleFa}</span>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      <WholesaleProductBanner
        varietyName={prefixedName}
        varietySlug={variety.slug}
        supportPhoneFa={SUPPORT_CONTACTS.phonePrimaryFa}
        supportPhoneTel={SUPPORT_CONTACTS.phonePrimaryTel}
      />

      {(descriptionParagraphs.length > 0 || attributes.length > 0) && (
        <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
          <h2 className="mb-4 text-xl font-bold text-ink">درباره {prefixedName}</h2>
          {descriptionParagraphs.map((paragraph, i) => (
            <p key={i} className="mb-3 max-w-3xl leading-[var(--leading-fa)] text-ink last:mb-0">
              {paragraph}
            </p>
          ))}
          {attributes.length > 0 && (
            <>
              <h3 className="mt-6 mb-3 text-sm font-semibold text-muted">ویژگی‌های پخت و دانه</h3>
              <dl className="flex flex-wrap gap-2.5">
                <div className="rounded-full border border-line/60 bg-surface-sunken px-3.5 py-1.5 text-xs font-medium">
                  <dt className="inline text-muted">نوع دانه: </dt>
                  <dd className="inline font-bold text-ink">{grainTypeLabel(variety.grainType)}</dd>
                </div>
                {attributes.map(([name, value]) => (
                  <div key={name} className="rounded-full border border-line/60 bg-surface-sunken px-3.5 py-1.5 text-xs font-medium">
                    <dt className="inline text-muted">{name}: </dt>
                    <dd className="inline font-bold text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>
      )}

      {lots.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-danger">
          در حال حاضر از این نوع برنج محموله‌ای برای فروش نداریم.
        </p>
      ) : (
        lots.map(({ lot }) => (
          <section
            key={lot.id}
            className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-bold text-ink">
                  شناسنامه محموله <LotCode code={lot.code} />
                </h2>
                <HarvestBadge harvestYear={lot.harvestYear} />
              </div>
              <a href={`/lot/${lot.code}`} className="text-xs font-semibold text-brand hover:underline">
                مشاهده شناسنامه، مدارک منتشرشده و تاریخچه قیمت محموله ←
              </a>
            </div>

            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 text-sm">
              <Field label="خاستگاه شالیزار">
                {lot.originCity}، {lot.originProvince}
              </Field>
              {lot.millName && <Field label="شالی‌کوبی">{lot.millName}</Field>}
              <Field label="درجه استاندارد">{gradeLabel(lot.grade)}</Field>
              <Field label="پایه قیمت هر کیلوگرم">
                <Price amountRial={lot.pricePerKgRial} className="font-bold text-brand-strong" />
              </Field>
              {lot.moisturePct && (
                <Field label="درصد رطوبت آزمون">{toPersianDigits(String(lot.moisturePct))}٪</Field>
              )}
              {lot.brokenGrainPct && (
                <Field label="درصد دانه شکسته">{toPersianDigits(String(lot.brokenGrainPct))}٪</Field>
              )}
            </dl>
          </section>
        ))
      )}

      <FaqAccordion
        title={`پرسش‌های متداول درباره ${prefixedName}`}
        faqs={productFaqs}
        className="mb-8"
      />

      <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">نظر خریداران</h2>
          {reviewSummary.reviewCount > 0 && (
            <p className="text-sm text-muted">
              <span className="tabular font-semibold text-ink">
                {toPersianDigits(reviewSummary.averageRating!.toFixed(1))}
              </span>{" "}
              از ۵ · {toPersianDigits(String(reviewSummary.reviewCount))} نظر
            </p>
          )}
        </div>

        {canSubmitReview ? (
          <div className="mb-6">
            <ReviewForm varietyId={variety.id} varietySlug={variety.slug} />
          </div>
        ) : (
          <div className="mb-6 rounded-xl border border-line/70 bg-surface-sunken/40 p-4 text-sm">
            {customer ? (
              <p className="text-muted">
                ثبت نظر پس از خرید و پرداخت موفق سفارش حاوی این محصول فعال می‌شود تا نظرات خریداران کاملاً واقعی و مستند باشند.
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-muted">
                  برای ثبت نظر خریداران درباره این محصول، لطفاً با شماره همراه خود وارد شوید.
                </p>
                <a
                  href={`/login`}
                  className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-strong"
                >
                  ورود به حساب کاربری
                </a>
              </div>
            )}
          </div>
        )}

        {reviewList.length === 0 ? (
          <p className="text-sm text-muted">هنوز نظری برای این محصول ثبت نشده است.</p>
        ) : (
          <ul className="space-y-4">
            {reviewList.map((review) => (
              <li key={review.id} className="border-b border-line pb-4 last:border-b-0">
                <div className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="text-accent" aria-label={`${toPersianDigits(String(review.rating))} از ۵ ستاره`}>
                    {"★".repeat(review.rating)}
                    <span className="text-line">{"★".repeat(5 - review.rating)}</span>
                  </span>
                  <span className="text-xs text-muted">{formatJalali(review.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm font-medium">{review.reviewerName}</p>
                {review.comment && <p className="mt-1 text-sm text-muted">{review.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {(matchingCategories.length > 0 || relatedVarieties.length > 0) && (
        <nav
          aria-label="دسته‌بندی و سایر ارقام مرتبط"
          className="rounded-2xl border border-line/70 bg-surface p-5 sm:p-6 shadow-[var(--shadow-card)] text-xs"
        >
          {matchingCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-muted">دسته‌بندی مرتبط:</span>
              {matchingCategories.map((cat) => (
                <a
                  key={cat.slug}
                  href={`/category/${cat.slug}`}
                  className="btn-press inline-flex items-center gap-1 rounded-full border border-line bg-surface-sunken px-3 py-1 font-semibold text-ink hover:border-brand hover:text-brand"
                >
                  <span>{cat.icon}</span>
                  <span>{cat.navLabel}</span>
                </a>
              ))}
            </div>
          )}

          {relatedVarieties.length > 0 && (
            <div className={matchingCategories.length > 0 ? "mt-4 border-t border-line/50 pt-4 flex flex-wrap items-center gap-2" : "flex flex-wrap items-center gap-2"}>
              <span className="font-bold text-muted">سایر ارقام برنج ایرانی:</span>
              {relatedVarieties.map((card) => (
                <a
                  key={card.variety.id}
                  href={`/rice/${card.variety.slug}`}
                  className="btn-press inline-flex items-center rounded-full border border-line/80 bg-surface px-3 py-1 font-medium text-ink hover:border-brand hover:text-brand"
                >
                  {withRicePrefix(card.variety.nameFa)}
                </a>
              ))}
            </div>
          )}
        </nav>
      )}
    </>
  );
}
