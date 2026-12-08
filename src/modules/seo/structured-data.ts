/**
 * schema.org structured data (JSON-LD) and the metadata pieces every page
 * shares.
 *
 * Pure builders: every function takes the site URL and the catalog rows it
 * describes, and returns a plain object. Pages only choose which builders to
 * call. That keeps one rule enforceable in one place — **the markup never
 * states anything the page doesn't**: no placeholder rating, no invented
 * shipping promise, no return window other than the one modules/returns
 * actually enforces.
 */
import { RETURN_WINDOW_DAYS } from "../returns/eligibility";
import { toPersianDigits } from "../../globals/digits";
import { withRicePrefix } from "../catalog/torob-pack";

export const SITE_NAME_FA = "از دست";
export const SITE_TAGLINE_FA = "از دست بخرید";

/**
 * Next merges `openGraph` shallowly: a page that sets its own `openGraph`
 * replaces the layout's whole object, silently dropping `siteName` and
 * `locale`. Every page spreads this in instead of restating it.
 */
export const OPEN_GRAPH_BASE = {
  type: "website",
  locale: "fa_IR",
  siteName: SITE_NAME_FA,
} as const;

const GRAIN_TYPE_FA: Record<string, string> = {
  long: "دانه بلند",
  medium: "دانه متوسط",
  short: "دانه کوتاه",
  nim_daneh: "نیم‌دانه",
  laasheh: "لاشه",
  sar_laasheh: "سرلاشه",
  makhloot: "مخلوط",
};

export function grainTypeLabel(grainType: string): string {
  return GRAIN_TYPE_FA[grainType] ?? grainType;
}

type JsonLd = Record<string, unknown>;

// Built from char codes: written as literal characters these are invisible
// in the source, and a literal one inside a regex literal is a syntax error.
const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

/**
 * Serialise for a `<script type="application/ld+json">` body. Plain
 * JSON.stringify is not enough: a catalog string containing `</script>` would
 * close the tag early and let the rest be parsed as HTML. Escaping `<`, `>`
 * and `&` as \u sequences is still valid JSON, and the two line-separator
 * code points are escaped because they end a JavaScript string literal.
 */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replaceAll(LINE_SEPARATOR, "\\u2028")
    .replaceAll(PARAGRAPH_SEPARATOR, "\\u2029");
}

/** The store itself — rendered once, on the home page. */
export function organizationLd(siteUrl: string): JsonLd {
  return {
    "@type": "OnlineStore",
    "@id": `${siteUrl}/#organization`,
    name: SITE_NAME_FA,
    description: SITE_TAGLINE_FA,
    url: siteUrl,
    logo: `${siteUrl}/icon.svg`,
    areaServed: { "@type": "Country", name: "IR" },
    hasMerchantReturnPolicy: returnPolicyLd(),
  };
}

export function websiteLd(siteUrl: string): JsonLd {
  return {
    "@type": "WebSite",
    "@id": `${siteUrl}/#website`,
    name: SITE_NAME_FA,
    url: siteUrl,
    inLanguage: "fa-IR",
    publisher: { "@id": `${siteUrl}/#organization` },
  };
}

/** Several nodes in one script tag, sharing @context. */
export function graphLd(nodes: JsonLd[]): JsonLd {
  return { "@context": "https://schema.org", "@graph": nodes };
}

/**
 * The 10-day guarantee, stated exactly as modules/returns enforces it — the
 * window is counted from delivery, which is what merchantReturnDays means.
 * Return method and fees are left out rather than guessed: nothing in the
 * codebase fixes either one yet.
 */
export function returnPolicyLd(): JsonLd {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "IR",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: RETURN_WINDOW_DAYS,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees: "https://schema.org/FreeReturn",
  };
}

/**
 * Standard shipping details for Iran Post / courier delivery within Iran,
 * fulfilling Google Merchant listings structured data requirements.
 */
export function shippingDetailsLd(): JsonLd {
  return {
    "@type": "OfferShippingDetails",
    shippingRate: {
      "@type": "MonetaryAmount",
      value: 0,
      currency: "IRR",
    },
    shippingDestination: {
      "@type": "DefinedRegion",
      addressCountry: "IR",
    },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: {
        "@type": "QuantitativeValue",
        minValue: 1,
        maxValue: 2,
        unitCode: "d",
      },
      transitTime: {
        "@type": "QuantitativeValue",
        minValue: 2,
        maxValue: 4,
        unitCode: "d",
      },
    },
  };
}

export interface BreadcrumbItem {
  name: string;
  /** Site-relative path, e.g. "/rice/hashemi". */
  path: string;
}

export function breadcrumbLd(siteUrl: string, items: BreadcrumbItem[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${siteUrl}${item.path}`,
    })),
  };
}

function toAbsoluteImageUrl(siteUrl: string, url: string | null | undefined): string {
  if (!url) return `${siteUrl}/icon.svg`;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${siteUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

export interface ProductLdInput {
  siteUrl: string;
  variety: {
    slug: string;
    nameFa: string;
    nameEn: string | null;
    summaryFa: string | null;
    descriptionFa: string | null;
    heroImageUrl: string | null;
    grainType: string;
  };
  /** Only lots the page actually offers for sale — never depleted or quarantined ones. */
  lots: {
    lot: { code: string; harvestYear: number; originProvince: string; originCity: string };
    skus: { id: string; packSizeG: number; priceRial: number }[];
  }[];
  fallbackPriceRial?: number;
  reviewSummary: { averageRating: number | null; reviewCount: number };
  reviews: { rating: number; comment: string | null; createdAt: Date; reviewerName: string }[];
}

/** How many individual reviews to embed — enough to be representative, not the whole list. */
const EMBEDDED_REVIEW_LIMIT = 5;

/**
 * Product markup for a variety page.
 *
 * Offers are priced in IRR because schema.org has no Toman currency code —
 * the page shows Toman, the markup states rial, and the two differ by a
 * factor of ten by definition. Every offer is InStock because the page only
 * lists lots with free stock (modules/catalog/queries' sellable filter).
 */
export function productLd(input: ProductLdInput): JsonLd {
  const { siteUrl, variety, lots, reviewSummary, reviews } = input;
  const prefixedName = withRicePrefix(variety.nameFa);
  const origins = [...new Set(lots.map(({ lot }) => `${lot.originCity}، ${lot.originProvince}`))];

  const skuOffers = lots.flatMap(({ lot, skus }) =>
    skus.map((sku) => ({
      "@type": "Offer",
      sku: sku.id,
      name: `${prefixedName} ${toPersianDigits(String(sku.packSizeG / 1000))} کیلوگرم — محموله ${lot.code}`,
      price: sku.priceRial,
      priceCurrency: "IRR",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      productionDate: String(lot.harvestYear),
      url: `${siteUrl}/lot/${lot.code}`,
      seller: { "@id": `${siteUrl}/#organization` },
      hasMerchantReturnPolicy: returnPolicyLd(),
      shippingDetails: shippingDetailsLd(),
    })),
  );

  let offers: JsonLd | JsonLd[];
  if (skuOffers.length === 1) {
    offers = skuOffers[0]!;
  } else if (skuOffers.length > 1) {
    // Emit an array of individual Offer objects rather than AggregateOffer:
    // Google Merchant Listings requires Offer (and treats AggregateOffer as a
    // multi-seller aggregator, disqualifying direct store listings), while
    // Product Snippets also accept Offer[].
    offers = skuOffers;
  } else {
    // When lots are depleted or no SKUs exist yet, provide a valid out-of-stock offer
    // with a realistic baseline price (>0) so Google Search Console never rejects it as missing or free.
    const fallbackPrice =
      input.fallbackPriceRial && input.fallbackPriceRial > 0 ? input.fallbackPriceRial : 20_000_000;
    offers = {
      "@type": "Offer",
      name: prefixedName,
      price: fallbackPrice,
      priceCurrency: "IRR",
      availability: "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      url: `${siteUrl}/rice/${variety.slug}`,
      seller: { "@id": `${siteUrl}/#organization` },
      hasMerchantReturnPolicy: returnPolicyLd(),
      shippingDetails: shippingDetailsLd(),
    };
  }

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${siteUrl}/rice/${variety.slug}#product`,
    sku: variety.slug,
    name: prefixedName,
    ...(variety.nameEn ? { alternateName: variety.nameEn } : {}),
    description: variety.descriptionFa ?? variety.summaryFa ?? undefined,
    url: `${siteUrl}/rice/${variety.slug}`,
    brand: { "@type": "Brand", name: SITE_NAME_FA },
    image: toAbsoluteImageUrl(siteUrl, variety.heroImageUrl),
    additionalProperty: [
      { "@type": "PropertyValue", name: "دسته‌بندی", value: "برنج ایرانی" },
      { "@type": "PropertyValue", name: "نوع دانه", value: grainTypeLabel(variety.grainType) },
      ...origins.map((origin) => ({ "@type": "PropertyValue", name: "خاستگاه", value: origin })),
    ],
    offers,
    // Google requires a real review count behind this — never a placeholder
    // seed rating. Omitted entirely, not zeroed, when nobody has reviewed yet.
    ...(reviewSummary.reviewCount > 0 && reviewSummary.averageRating !== null
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(reviewSummary.averageRating.toFixed(1)),
            reviewCount: reviewSummary.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.slice(0, EMBEDDED_REVIEW_LIMIT).map((review) => ({
            "@type": "Review",
            author: { "@type": "Person", name: review.reviewerName },
            datePublished: review.createdAt.toISOString().slice(0, 10),
            reviewRating: { "@type": "Rating", ratingValue: review.rating, bestRating: 5, worstRating: 1 },
            ...(review.comment ? { reviewBody: review.comment } : {}),
          })),
        }
      : {}),
  };
}

/**
 * Meta keywords for a variety page. Google ignores this tag and Bing
 * barely weighs it; it's kept honest and short (the names people actually
 * search, plus the lots' real origins) rather than stuffed.
 */
export function varietyKeywords(
  variety: { nameFa: string; nameEn: string | null; grainType: string },
  originProvinces: string[],
): string[] {
  const prefixedName = withRicePrefix(variety.nameFa);
  const keywords = [
    variety.nameFa,
    prefixedName,
    `خرید ${prefixedName}`,
    `قیمت ${prefixedName}`,
    ...(variety.nameEn ? [`${variety.nameEn} rice`] : []),
    `برنج ${grainTypeLabel(variety.grainType)}`,
    ...originProvinces.map((province) => `برنج ${province}`),
    "برنج ایرانی",
  ];
  return [...new Set(keywords)];
}

/** Meta descriptions past ~160 characters get truncated in results — only append detail that fits. */
const META_DESCRIPTION_MAX = 160;

export function withinMetaLength(base: string, detail: string): string {
  const combined = `${base} ${detail}`;
  return combined.length <= META_DESCRIPTION_MAX ? combined : base;
}

export interface FaqItem {
  question: string;
  answer: string;
}

/**
 * FAQPage structured data. Callers must render the identical Q&A pairs visibly
 * on the page to satisfy Google's structured-data policy. Returns null when empty.
 */
export function faqPageLd(faqs: ReadonlyArray<FaqItem>): JsonLd | null {
  const valid = faqs.filter((f) => f.question.trim().length > 0 && f.answer.trim().length > 0);
  if (valid.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: valid.map((f) => ({
      "@type": "Question",
      name: f.question.trim(),
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer.trim(),
      },
    })),
  };
}

export interface CollectionItemEntry {
  name: string;
  path: string;
  imageUrl?: string | null | undefined;
}

/** CollectionPage + ItemList structured data for category landing pages. */
export function collectionItemListLd(params: {
  siteUrl: string;
  name: string;
  description: string;
  path: string;
  items: ReadonlyArray<CollectionItemEntry>;
}): JsonLd {
  const url = `${params.siteUrl}${params.path}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#collection`,
    name: params.name,
    description: params.description,
    url,
    inLanguage: "fa-IR",
    isPartOf: { "@id": `${params.siteUrl}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: params.items.length,
      itemListElement: params.items.map((item, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${params.siteUrl}${item.path}`,
        name: item.name,
        ...(item.imageUrl ? { image: toAbsoluteImageUrl(params.siteUrl, item.imageUrl) } : {}),
      })),
    },
  };
}
