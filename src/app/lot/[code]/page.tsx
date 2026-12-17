import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLotPassport } from "../../../modules/catalog/queries";
import { withRicePrefix } from "../../../modules/catalog/torob-pack";
import { priceChangePct } from "../../../modules/pricing/price";
import { formatJalali } from "../../../globals/date";
import { formatPercentFa, toPersianDigits } from "../../../globals/digits";
import { rial } from "../../../globals/money";
import { Field, HarvestBadge, LotCode, Price, Weight, gradeLabel } from "../../../components/primitives";
import { PriceHistoryChart } from "../../../components/PriceHistoryChart";
import { JsonLd } from "../../../components/JsonLd";
import { breadcrumbLd, OPEN_GRAPH_BASE } from "../../../modules/seo/structured-data";
import { SITE_URL } from "../../../globals/site";
import { LotMediaGallery } from "../../../components/LotMediaGallery";
import { isDemoCatalogCode, isIndexablePassport } from "../../../modules/seo/indexing";

/** A passport is near-immutable once the lot ships; cache it hard. */
export const revalidate = 3600;

interface PageProps {
  params: Promise<{ code: string }>;
}

const CERT_LABEL_FA: Record<string, string> = {
  lab_analysis: "آزمون آزمایشگاهی",
  origin: "گواهی خاستگاه",
  organic: "گواهی ارگانیک",
  health: "گواهی بهداشت",
};

const CROP_CYCLE_FA: Record<string, string> = {
  first: "کشت اول",
  ratoon: "کشت دوم (راتون)",
  single: "تک‌کشت",
  days_120: "کشت ۱۲۰ روزه",
};

const STATUS_NOTE_FA: Record<string, string> = {
  incoming: "این محموله هنوز به انبار نرسیده است.",
  active: "این محموله هم‌اکنون در حال فروش است.",
  depleted: "موجودی این محموله به پایان رسیده است.",
  quarantined: "فروش این محموله موقتاً متوقف شده است.",
  archived: "این محموله بایگانی شده است.",
};

function toAbsoluteImageUrl(url: string | null | undefined): string {
  if (!url) return `${SITE_URL}/icon.svg`;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const passport = await getLotPassport(code);
  if (!passport) notFound();
  if (isDemoCatalogCode(passport.lot.code) && passport.lot.deletedAt) notFound();

  const { lot, variety, skus } = passport;
  const prefixedName = withRicePrefix(variety.nameFa);
  const title = `شناسنامه محموله ${lot.code}`;
  // Persian digits in the snippet too: a Latin "1405" in a Persian result
  // reads as a foreign string to the people this page is written for.
  const description = `${prefixedName} از ${lot.originCity}، ${lot.originProvince} — برداشت ${toPersianDigits(String(lot.harvestYear))}، درجه ${gradeLabel(lot.grade)}.`;

  const availableG = lot.quantityOnHandG - lot.quantityReservedG;
  const sellableSkus = skus.filter((sku) => sku.isActive && !sku.deletedAt && sku.packSizeG <= availableG);
  const inStock =
    variety.isPublished &&
    !variety.deletedAt &&
    !lot.deletedAt &&
    lot.status === "active" &&
    sellableSkus.length > 0;
  const minPriceRial = sellableSkus.length > 0 ? Math.min(...sellableSkus.map((s) => s.priceRial)) : 0;
  const priceToman = Math.round(minPriceRial / 10);

  const heroImage = variety.heroImageUrl || variety.galleryImageUrls?.[0];
  const fullImageUrl = toAbsoluteImageUrl(heroImage);

  return {
    title,
    description,
    keywords: [lot.code, prefixedName, `برنج ${lot.originCity}`, `برنج ${lot.originProvince}`],
    alternates: { canonical: `/lot/${lot.code}` },
    openGraph: {
      ...OPEN_GRAPH_BASE,
      title,
      description,
      url: `/lot/${lot.code}`,
      images: [
        {
          url: fullImageUrl,
          alt: `${prefixedName} - محموله ${lot.code}`,
        },
      ],
    },
    // A passport is a reference page reached by QR, not a search landing page;
    // it should be indexable but never compete with the variety page.
    robots: { index: isIndexablePassport(lot), follow: true },
    other: {
      product_id: `${variety.id}-${lot.code}`,
      product_name: `${prefixedName} (محموله ${lot.code})`,
      product_price: String(priceToman),
      product_old_price: String(priceToman),
      availability: inStock ? "instock" : "outofstock",
      guarantee: "۱۰ روز ضمانت بازگشت و پخت آزدست",
    },
  };
}

export default async function LotPassportPage({ params }: PageProps) {
  const { code } = await params;
  const passport = await getLotPassport(code);
  if (!passport) notFound();
  if (isDemoCatalogCode(passport.lot.code) && passport.lot.deletedAt) notFound();

  const { lot, variety, skus, certificates, priceHistory, media } = passport;
  const prefixedName = withRicePrefix(variety.nameFa);
  const productPublished = variety.isPublished && !variety.deletedAt;
  const availableG = lot.quantityOnHandG - lot.quantityReservedG;
  const canShop = variety.isPublished && !variety.deletedAt && !lot.deletedAt && lot.status === "active"
    && skus.some((sku) => sku.isActive && !sku.deletedAt && sku.packSizeG <= availableG);
  const first = priceHistory[0];
  const last = priceHistory[priceHistory.length - 1];
  const change =
    first && last && first.id !== last.id
      ? priceChangePct(rial(first.pricePerKgRial), rial(last.pricePerKgRial))
      : null;

  return (
    <>
      <JsonLd
        data={breadcrumbLd(SITE_URL, [
          { name: "انواع برنج", path: "/" },
          ...(productPublished ? [{ name: prefixedName, path: `/rice/${variety.slug}` }] : []),
          { name: `محموله ${lot.code}`, path: `/lot/${lot.code}` },
        ])}
      />
      <nav aria-label="مسیر صفحه" className="mb-6 text-sm text-muted">
        <a href="/" className="hover:text-brand">
          انواع برنج
        </a>
        <span className="px-2">/</span>
        {productPublished ? <a href={`/rice/${variety.slug}`} className="hover:text-brand">{prefixedName}</a> : <span>{prefixedName}</span>}
        <span className="px-2">/</span>
        <span aria-current="page">شناسنامه محموله</span>
      </nav>

      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-bold text-accent">
            <span>📜</span>
            <span>شناسنامه و اطلاعات محموله</span>
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold text-ink">
            محموله <LotCode code={lot.code} />
          </h1>
          <HarvestBadge harvestYear={lot.harvestYear} />
        </div>
        <p className="mt-2 text-sm text-muted">
          رقم: <strong className="text-ink">{prefixedName}</strong> — {canShop ? STATUS_NOTE_FA.active : lot.status === "active" ? "این محموله در حال حاضر برای فروش ارائه نمی‌شود." : STATUS_NOTE_FA[lot.status] ?? ""}
        </p>
      </header>

      <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
        <h2 className="mb-5 text-xl font-bold text-ink border-b border-line/60 pb-3">خاستگاه مزرعه و آزمون‌های کیفی</h2>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 text-sm">
          <Field label="استان">{lot.originProvince}</Field>
          <Field label="شهر / شالیزار">{lot.originCity}</Field>
          {lot.millName && <Field label="کارخانه شالی‌کوبی">{lot.millName}</Field>}
          <Field label="سال برداشت">
            <span className="tabular font-bold text-ink">{toPersianDigits(String(lot.harvestYear))}</span>
          </Field>
          <Field label="نوبت کشت">{CROP_CYCLE_FA[lot.cropCycle] ?? lot.cropCycle}</Field>
          <Field label="درجه استاندارد">{gradeLabel(lot.grade)}</Field>
          {lot.moisturePct && (
            <Field label="درصد رطوبت آزمون">
              <span className="tabular font-bold text-brand-strong">{formatPercentFa(lot.moisturePct)}</span>
            </Field>
          )}
          {lot.brokenGrainPct && (
            <Field label="درصد دانه شکسته">
              <span className="tabular font-bold text-brand-strong">{formatPercentFa(lot.brokenGrainPct)}</span>
            </Field>
          )}
          {lot.receivedAt && <Field label="تاریخ ورود به انبار مرکزی">{formatJalali(lot.receivedAt)}</Field>}
        </dl>
      </section>

      {certificates.length > 0 ? (
        <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
          <h2 className="mb-4 text-xl font-bold text-ink border-b border-line/60 pb-3">مدارک منتشرشده محموله</h2>
          <ul className="space-y-3">
            {certificates.map((cert) => (
              <li key={cert.id} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-surface-sunken/60 p-3">
                <div>
                  <span className="font-bold text-ink">{CERT_LABEL_FA[cert.kind] ?? cert.kind}</span>
                  <span className="text-muted text-xs"> — صادرکننده: {cert.issuer}</span>
                  {cert.referenceNo && (
                    <>
                      {" "}
                      <span className="ltr-run text-xs text-muted font-mono">({cert.referenceNo})</span>
                    </>
                  )}
                </div>
                <div className="flex items-baseline gap-3 text-xs">
                  <span className="text-muted">{formatJalali(cert.issuedAt)}</span>
                  <a href={cert.fileUrl} className="font-bold text-brand hover:underline">
                    مشاهده سند ←
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="mb-8 rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
          <h2 className="mb-2 font-bold text-ink">مدارک محموله</h2>
          <p>هنوز گواهی یا گزارش آزمایشگاهی عمومی برای این محموله منتشر نشده است.</p>
        </section>
      )}

      <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)]">
        <h2 className="mb-1 text-lg font-semibold">سابقه قیمت هر کیلوگرم</h2>
        <p className="mb-4 text-sm text-muted">
          قیمت این محموله از زمان ورود تا امروز. چیزی پنهان نمی‌کنیم.
        </p>

        {priceHistory.length === 0 ? (
          <p className="text-muted">هنوز تغییری ثبت نشده است.</p>
        ) : (
          <>
            {change !== null && (
              <p className="mb-4 text-sm">
                تغییر از اولین ثبت:{" "}
                <span className={change >= 0 ? "text-danger" : "text-success"}>
                  {change >= 0 ? "+" : "−"}
                  {formatPercentFa(Math.abs(change))}
                </span>
              </p>
            )}
            {priceHistory.length > 1 && (
              <div className="mb-6">
                <PriceHistoryChart
                  points={priceHistory.map((entry) => ({
                    id: entry.id,
                    effectiveFromIso: entry.effectiveFrom.toISOString(),
                    pricePerKgRial: entry.pricePerKgRial,
                  }))}
                />
              </div>
            )}
            <ol className="space-y-2">
              {priceHistory.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-baseline justify-between border-b border-line pb-2 last:border-b-0"
                >
                  <span className="text-sm text-muted">{formatJalali(entry.effectiveFrom)}</span>
                  <Price amountRial={entry.pricePerKgRial} className="font-medium" />
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      {media && media.length > 0 && (
        <section className="mb-8">
          <LotMediaGallery media={media} lotCode={lot.code} />
        </section>
      )}

      {skus.length > 0 && (
        <section className="mb-8 rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-3">
            <h2 className="text-lg font-bold text-ink">بسته‌بندی‌های ثبت‌شده این محموله</h2>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            {skus.map((sku) => {
              const perKg = Math.round((sku.priceRial / sku.packSizeG) * 1000);
              return (
                <li key={sku.id} className="flex flex-col justify-between rounded-xl border border-line bg-surface-sunken p-4 text-center">
                  <div>
                    <div className="font-bold text-sm text-ink mb-1">
                      <Weight valueG={sku.packSizeG} />
                    </div>
                    <div className="mt-1 mb-1">
                      <Price amountRial={sku.priceRial} className="text-base font-extrabold text-brand-strong" />
                    </div>
                    <div className="text-[11px] text-muted mb-3">
                      هر کیلو <Price amountRial={perKg} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {canShop && <div className="mt-5 border-t border-line pt-4 text-sm">
            <p className="mb-3 text-muted">برای خرید، وزن مورد نظر را در صفحه محصول انتخاب کنید. محموله بر اساس موجودی و اولویت برداشت قدیمی‌تر تخصیص می‌یابد و ممکن است با این شناسنامه متفاوت باشد.</p>
            <a href={`/rice/${variety.slug}`} className="inline-block rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-strong">مشاهده بسته‌های قابل خرید محصول ←</a>
          </div>}
        </section>
      )}

      {variety.isPublished && !variety.deletedAt && <p className="text-sm text-muted">
        <a href={`/rice/${variety.slug}`} className="text-brand hover:underline">
          بازگشت به {prefixedName}
        </a>
      </p>}
    </>
  );
}
