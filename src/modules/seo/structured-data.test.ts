import { describe, expect, it } from "vitest";
import { RETURN_WINDOW_DAYS } from "../returns/eligibility";
import {
  breadcrumbLd,
  collectionItemListLd,
  faqPageLd,
  graphLd,
  organizationLd,
  productLd,
  returnPolicyLd,
  serializeJsonLd,
  shippingDetailsLd,
  varietyKeywords,
  websiteLd,
  withinMetaLength,
  type ProductLdInput,
} from "./structured-data";

const SITE = "https://irice.example";

function baseProduct(overrides: Partial<ProductLdInput> = {}): ProductLdInput {
  return {
    siteUrl: SITE,
    variety: {
      slug: "hashemi",
      nameFa: "هاشمی",
      nameEn: "Hashemi",
      summaryFa: "خلاصه",
      descriptionFa: "توضیح کامل",
      heroImageUrl: null,
      grainType: "long",
    },
    lots: [
      {
        lot: { code: "HSH-1405-02", harvestYear: 1405, originProvince: "گیلان", originCity: "آستانه اشرفیه" },
        skus: [
          { id: "sku-1", packSizeG: 5000, priceRial: 29_900_000 },
          { id: "sku-2", packSizeG: 10_000, priceRial: 59_000_000 },
        ],
      },
    ],
    reviewSummary: { averageRating: null, reviewCount: 0 },
    reviews: [],
    ...overrides,
  };
}

describe("serializeJsonLd()", () => {
  it("cannot be broken out of its <script> tag by catalog text", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
    // ...and it is still valid JSON that round-trips to the original string.
    expect(JSON.parse(out)).toEqual({ name: "</script><script>alert(1)</script>" });
  });

  it("escapes the line separators that terminate a JS string literal", () => {
    const LS = String.fromCharCode(0x2028);
    const PS = String.fromCharCode(0x2029);
    const text = `a${LS}b${PS}c`;
    const out = serializeJsonLd({ text });
    expect(out.includes(LS) || out.includes(PS)).toBe(false);
    expect(JSON.parse(out)).toEqual({ text });
  });

  it("keeps Persian text intact", () => {
    expect(JSON.parse(serializeJsonLd({ name: "طارم هاشمی" }))).toEqual({ name: "طارم هاشمی" });
  });
});

describe("returnPolicyLd()", () => {
  it("states exactly the window, returnMethod and returnFees for Google Merchant listings", () => {
    expect(returnPolicyLd()).toMatchObject({
      "@type": "MerchantReturnPolicy",
      applicableCountry: "IR",
      merchantReturnDays: RETURN_WINDOW_DAYS,
      returnMethod: "https://schema.org/ReturnByMail",
      returnFees: "https://schema.org/FreeReturn",
    });
  });
});

describe("shippingDetailsLd()", () => {
  it("provides complete delivery and destination details for Iran", () => {
    expect(shippingDetailsLd()).toMatchObject({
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
    });
  });
});

describe("organizationLd() / websiteLd() / graphLd()", () => {
  it("links the website to the store by @id, in one graph", () => {
    const graph = graphLd([organizationLd(SITE), websiteLd(SITE)]);
    const [org, site] = graph["@graph"] as Record<string, unknown>[];
    expect(org?.["@type"]).toBe("OnlineStore");
    expect(site?.publisher).toEqual({ "@id": org?.["@id"] });
    expect(site?.inLanguage).toBe("fa-IR");
  });
});

describe("breadcrumbLd()", () => {
  it("numbers items from 1 and makes every URL absolute", () => {
    const ld = breadcrumbLd(SITE, [
      { name: "انواع برنج", path: "/" },
      { name: "هاشمی", path: "/rice/hashemi" },
    ]);
    expect(ld.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "انواع برنج", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "هاشمی", item: `${SITE}/rice/hashemi` },
    ]);
  });
});

describe("productLd()", () => {
  it("emits individual Offer items carrying return policy and shipping details for Merchant listings", () => {
    const ld = productLd(baseProduct());
    expect(Array.isArray(ld.offers)).toBe(true);
    const offers = ld.offers as Record<string, unknown>[];
    expect(offers).toHaveLength(2);
    expect(offers[0]).toMatchObject({
      "@type": "Offer",
      priceCurrency: "IRR",
      price: 29_900_000,
      url: `${SITE}/lot/HSH-1405-02`,
    });
    expect(offers[0]?.hasMerchantReturnPolicy).toEqual(returnPolicyLd());
    expect(offers[0]?.shippingDetails).toEqual(shippingDetailsLd());
    expect(offers[1]).toMatchObject({
      "@type": "Offer",
      priceCurrency: "IRR",
      price: 59_000_000,
    });
  });

  it("prefixes برنج in Product and Offer names without duplicating existing برنج", () => {
    const unprefixed = productLd(
      baseProduct({
        variety: { ...baseProduct().variety, nameFa: "شاهدانه فجر سوزنی (سورت شده)" },
      }),
    );
    expect(unprefixed.name).toBe("برنج شاهدانه فجر سوزنی (سورت شده)");
    const unprefixedOffers = unprefixed.offers as Record<string, unknown>[];
    expect(unprefixedOffers[0]?.name).toBe("برنج شاهدانه فجر سوزنی (سورت شده) ۵ کیلوگرم — محموله HSH-1405-02");

    const alreadyPrefixedOutOfStock = productLd(
      baseProduct({
        variety: { ...baseProduct().variety, nameFa: "برنج هاشمی" },
        lots: [],
      }),
    );
    expect(alreadyPrefixedOutOfStock.name).toBe("برنج هاشمی");
    expect((alreadyPrefixedOutOfStock.offers as Record<string, unknown>).name).toBe("برنج هاشمی");
  });

  it("does not emit invalid top-level category string that fails Google GPC validation", () => {
    const ld = productLd(baseProduct());
    expect(ld).not.toHaveProperty("category");
    const props = ld.additionalProperty as { name: string; value: string }[];
    expect(props.some((p) => p.name === "دسته‌بندی" && p.value === "برنج ایرانی")).toBe(true);
  });

  it("emits a valid positive-priced OutOfStock offer when lots are empty so Google never rejects price", () => {
    const ld = productLd(baseProduct({ lots: [] }));
    const offer = ld.offers as Record<string, unknown>;
    expect(offer).toMatchObject({
      "@type": "Offer",
      availability: "https://schema.org/OutOfStock",
      priceCurrency: "IRR",
      url: `${SITE}/rice/hashemi`,
    });
    expect(Number(offer.price)).toBeGreaterThan(0);
    expect(offer.hasMerchantReturnPolicy).toEqual(returnPolicyLd());
    expect(offer.shippingDetails).toEqual(shippingDetailsLd());
  });

  it("always emits absolute image URL even when heroImageUrl is null or relative", () => {
    const ld = productLd(baseProduct({ variety: { ...baseProduct().variety, heroImageUrl: "/media/test.jpg" } }));
    expect(ld.image).toBe(`${SITE}/media/test.jpg`);
    const ldDefault = productLd(baseProduct({ variety: { ...baseProduct().variety, heroImageUrl: null } }));
    expect(ldDefault.image).toBe(`${SITE}/icon.svg`);
  });

  it("prefers the full description over the one-line summary", () => {
    expect(productLd(baseProduct()).description).toBe("توضیح کامل");
  });

  it("never claims a rating when nobody has reviewed yet", () => {
    const ld = productLd(baseProduct());
    expect(ld).not.toHaveProperty("aggregateRating");
    expect(ld).not.toHaveProperty("review");
  });

  it("embeds real reviews, capped, alongside the aggregate", () => {
    const reviews = Array.from({ length: 8 }, (_, i) => ({
      rating: 4,
      comment: i === 0 ? "عالی" : null,
      createdAt: new Date("2026-09-01T00:00:00Z"),
      reviewerName: "خریدار تأییدشده",
    }));
    const ld = productLd(baseProduct({ reviewSummary: { averageRating: 4.25, reviewCount: 8 }, reviews }));
    expect(ld.aggregateRating).toMatchObject({ ratingValue: 4.3, reviewCount: 8, bestRating: 5 });
    const embedded = ld.review as Record<string, unknown>[];
    expect(embedded).toHaveLength(5);
    expect(embedded[0]).toMatchObject({ reviewBody: "عالی", datePublished: "2026-09-01" });
    expect(embedded[1]).not.toHaveProperty("reviewBody");
  });

  it("lists each distinct lot origin once", () => {
    const input = baseProduct();
    input.lots.push({ ...input.lots[0]!, lot: { ...input.lots[0]!.lot, code: "HSH-1404-01" } });
    const props = productLd(input).additionalProperty as { name: string; value: string }[];
    expect(props.filter((p) => p.name === "خاستگاه")).toHaveLength(1);
  });
});

describe("varietyKeywords()", () => {
  it("covers the searched names and real origins, with no duplicates", () => {
    const keywords = varietyKeywords({ nameFa: "هاشمی", nameEn: "Hashemi", grainType: "long" }, ["گیلان", "گیلان"]);
    expect(keywords).toContain("خرید برنج هاشمی");
    expect(keywords).toContain("Hashemi rice");
    expect(keywords).toContain("برنج گیلان");
    expect(new Set(keywords).size).toBe(keywords.length);
  });

  it("avoids برنج برنج duplication when variety name already includes برنج", () => {
    const keywords = varietyKeywords({ nameFa: "برنج هاشمی", nameEn: null, grainType: "long" }, []);
    expect(keywords).toContain("برنج هاشمی");
    expect(keywords).toContain("خرید برنج هاشمی");
    expect(keywords).toContain("قیمت برنج هاشمی");
    expect(keywords.some((k) => k.includes("برنج برنج"))).toBe(false);
  });
});

describe("withinMetaLength()", () => {
  it("appends detail only when the result stays within the snippet limit", () => {
    expect(withinMetaLength("کوتاه", "جزئیات")).toBe("کوتاه جزئیات");
    const long = "ب".repeat(150);
    expect(withinMetaLength(long, "جزئیات بیشتر از ده حرف")).toBe(long);
  });
});

describe("faqPageLd() and collectionItemListLd()", () => {
  it("returns null for empty FAQs and emits schema.org FAQPage when items exist", () => {
    expect(faqPageLd([])).toBeNull();
    expect(faqPageLd([{ question: " ", answer: "x" }])).toBeNull();

    const ld = faqPageLd([
      { question: "آیا برنج دمسیاه معطر است؟", answer: "بله، عطر اصیل طبیعی دارد." },
    ]);
    expect(ld).toMatchObject({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "آیا برنج دمسیاه معطر است؟",
          acceptedAnswer: {
            "@type": "Answer",
            text: "بله، عطر اصیل طبیعی دارد.",
          },
        },
      ],
    });
  });

  it("builds CollectionPage with ordered ItemList entries", () => {
    const ld = collectionItemListLd({
      siteUrl: SITE,
      name: "خرید برنج دمسیاه",
      description: "توضیحات دسته",
      path: "/category/domsiah",
      items: [{ name: "دمسیاه", path: "/rice/domsiah", imageUrl: "/media/domsiah.webp" }],
    });
    expect(ld).toMatchObject({
      "@type": "CollectionPage",
      url: `${SITE}/category/domsiah`,
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: 1,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            url: `${SITE}/rice/domsiah`,
            image: `${SITE}/media/domsiah.webp`,
          },
        ],
      },
    });
  });
});
