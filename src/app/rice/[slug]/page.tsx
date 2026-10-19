import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getVarietyBySlug, getActiveProductBadges } from "../../../modules/catalog/queries";
import { derivePrice } from "../../../modules/pricing/price";
import { rial } from "../../../globals/money";
import { grams } from "../../../globals/weight";
import { toPersianDigits } from "../../../globals/digits";
import { Field, HarvestBadge, LotCode, Price, Weight, gradeLabel } from "../../../components/primitives";
import { AddToCartButton } from "../../../components/AddToCartButton";
import { ProductGallery } from "../../../components/ProductGallery";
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
import { getCurrentCustomer } from "../../lib/session";
import { ReviewForm } from "./ReviewForm";
import { SITE_URL } from "../../../globals/site";

export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getVarietyBySlug(slug);
  if (!detail) return { title: "یافت نشد" };

  const { variety, lots } = detail;
  const origin = lots[0]?.lot;
  const originDetail = origin
    ? `${variety.nameFa} از ${origin.originCity}، برداشت ${toPersianDigits(String(origin.harvestYear))}، با شناسنامه محموله.`
    : null;
  const description = variety.summaryFa
    ? originDetail
      ? withinMetaLength(variety.summaryFa, originDetail)
      : variety.summaryFa
    : (originDetail ?? `${variety.nameFa} — برنج ایرانی درجه یک.`);
  const title = `خرید برنج ${variety.nameFa}`;

  return {
    title,
    description,
    keywords: varietyKeywords(variety, [...new Set(lots.map(({ lot }) => lot.originProvince))]),
    alternates: { canonical: `/rice/${variety.slug}` },
    openGraph: {
      ...OPEN_GRAPH_BASE,
      title,
      description,
      url: `/rice/${variety.slug}`,
      ...(variety.heroImageUrl ? { images: [variety.heroImageUrl] } : {}),
    },
  };
}

export default async function VarietyPage({ params }: PageProps) {
  const { slug } = await params;
  const detail = await getVarietyBySlug(slug);
  if (!detail) notFound();

  const { variety, lots } = detail;
  const lead = lots[0];

  const [reviewSummary, reviewList, customer, badges] = await Promise.all([
    getVarietyReviewSummary(variety.id),
    listVarietyReviews(variety.id),
    getCurrentCustomer(),
    getActiveProductBadges(),
  ]);
  const canSubmitReview = customer ? await canReview(customer.id, variety.id) : false;

  const attributes = Object.entries(variety.attributes ?? {});
  const descriptionParagraphs = (variety.descriptionFa ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <>
      <JsonLd data={productLd({ siteUrl: SITE_URL, variety, lots, reviewSummary, reviews: reviewList })} />
      <JsonLd
        data={breadcrumbLd(SITE_URL, [
          { name: "انواع برنج", path: "/" },
          { name: variety.nameFa, path: `/rice/${variety.slug}` },
        ])}
      />

      <nav aria-label="مسیر صفحه" className="mb-6 text-sm text-muted">
        <a href="/" className="hover:text-brand">
          انواع برنج
        </a>
        <span className="px-2">/</span>
        <span aria-current="page">{variety.nameFa}</span>
      </nav>

      <ProductGallery
        title={variety.nameFa}
        heroImageUrl={variety.heroImageUrl}
        galleryImageUrls={variety.galleryImageUrls}
      />

      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">{variety.nameFa}</h1>
          {lead && <HarvestBadge harvestYear={lead.lot.harvestYear} />}
        </div>
        {variety.summaryFa && <p className="mt-3 max-w-2xl text-muted">{variety.summaryFa}</p>}
      </header>

      {lots.length > 0 && (
        <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-ink">انتخاب وزن کیسه و ثبت سفارش</h2>
                <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-bold text-accent">
                  ✨ امکان سفارش بسته نمونه آزمایشی
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted">
                برای اطمینان خاطر، ابتدا بسته ۳۵۰ گرمی را پخت و شخصاً کیفیت عطر و قد کشیدن را ارزیابی فرمایید.
              </p>
            </div>
            {lead && (
              <a href={`/lot/${lead.lot.code}`} className="text-xs font-semibold text-brand hover:underline">
                استعلام شناسنامه و آزمون آزمایشگاهی محموله ({lead.lot.code}) ←
              </a>
            )}
          </div>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {(() => {
              const seen = new Set<number>();
              const allSkus = lots
                .flatMap(({ lot, skus }) => skus)
                .filter((sku) => {
                  if (seen.has(sku.packSizeG)) return false;
                  seen.add(sku.packSizeG);
                  return true;
                })
                .sort((a, b) => a.packSizeG - b.packSizeG);

              return allSkus.map((sku) => {
                const isSample = sku.packSizeG < 1000;
                const kg = Math.round(sku.packSizeG / 1000);
                const perKg = Math.round((sku.priceRial / sku.packSizeG) * 1000);
                const isFamilyValue = sku.packSizeG >= 10000;

                return (
                  <li
                    key={sku.id}
                    className={`group flex flex-col justify-between rounded-2xl border p-4 sm:p-5 text-center transition-all duration-200 hover:shadow-luxury ${
                      isSample
                        ? "border-accent/70 bg-accent/5 ring-1 ring-accent/30 hover:border-accent hover:bg-accent/10"
                        : isFamilyValue
                          ? "border-brand/40 bg-surface ring-1 ring-brand/15 hover:border-brand shadow-xs"
                          : "border-line/80 bg-surface-sunken/40 hover:border-accent hover:bg-surface"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-center gap-1.5 mb-2">
                        {isSample ? (
                          <span className="inline-block rounded-md bg-accent/20 px-2.5 py-0.5 text-[11px] font-extrabold text-accent">
                            ✨ نمونه پخت ({toPersianDigits(String(sku.packSizeG))} گرم)
                          </span>
                        ) : isFamilyValue ? (
                          <span className="inline-block rounded-md bg-brand/15 px-2.5 py-0.5 text-[11px] font-extrabold text-brand-strong">
                            کیسه {toPersianDigits(String(kg))} کیلویی · صرفه اقتصادی
                          </span>
                        ) : (
                          <span className="inline-block rounded-md bg-brand/10 px-2.5 py-0.5 text-[11px] font-bold text-brand">
                            کیسه {toPersianDigits(String(kg))} کیلویی
                          </span>
                        )}
                      </div>

                      <div className="mt-2 mb-1">
                        <Price amountRial={sku.priceRial} className="text-xl font-extrabold text-brand-strong" />
                      </div>

                      <div className="text-xs text-muted mb-3 flex items-center justify-center gap-1">
                        <span>نرخ هر کیلوگرم:</span>
                        <Price amountRial={perKg} className="font-semibold text-ink" />
                      </div>

                      {isSample && (
                        <p className="mb-3 text-[11px] text-accent font-medium leading-tight">
                          مناسب ۲ تا ۳ پیمانه پلو جهت ارزیابی عطر و ری در منزل
                        </p>
                      )}
                    </div>

                    <div className="mt-3 pt-3 border-t border-line/40">
                      <AddToCartButton
                        varietyId={variety.id}
                        varietyName={variety.nameFa}
                        packSizeG={sku.packSizeG}
                      />
                    </div>
                  </li>
                );
              });
            })()}
          </ul>

          {/* Trust Reassurance Badges Banner (Admin Manageable) */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 border-t border-line/50 pt-5 text-xs text-muted">
            {badges && badges.length > 0 ? (
              badges.map((badge) => (
                <div key={badge.id} className="flex items-center gap-2 rounded-xl bg-surface-sunken/40 p-2.5 border border-line/40">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent text-sm">
                    {badge.iconEmoji}
                  </span>
                  <div>
                    <strong className="block text-ink text-xs">{badge.titleFa}:</strong>
                    <span className="text-[11px] text-muted leading-tight">{badge.subtitleFa}</span>
                  </div>
                </div>
              ))
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent text-xs">
                    🛡️
                  </span>
                  <span><strong>ضمانت ۱۰ روزه پخت:</strong> امکان مرجوعی بی‌قیدوشرط کیسه</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand text-xs">
                    🌾
                  </span>
                  <span><strong>۱۰۰٪ یکدست و خالص:</strong> بدون هیچ‌گونه اختلاط</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success/15 text-success text-xs">
                    📦
                  </span>
                  <span><strong>کیسه متقال سنتی:</strong> محافظ عطر و رطوبت برنج</span>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {(descriptionParagraphs.length > 0 || attributes.length > 0) && (
        <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
          <h2 className="mb-4 text-xl font-bold text-ink">درباره برنج {variety.nameFa}</h2>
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
                مشاهده گواهی آزمایشگاهی و تاریخچه قیمت محموله ←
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
    </>
  );
}
