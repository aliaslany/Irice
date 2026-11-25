import { describe, expect, it } from "vitest";
import { buildGuideFaqs, matchVarietiesForGuide } from "./product-bridge";
import { RICE_CATEGORIES, categorySlugFromQuery, getRiceCategoryBySlug } from "../catalog/categories";
import type { VarietyCard } from "../catalog/queries";
import type { Variety } from "../../db/schema/index";

const now = new Date("2026-11-01T00:00:00Z");

function cardFixture(slug: string, nameFa: string, grainType: Variety["grainType"], inStock = true, packs = [5000, 10000]): VarietyCard {
  return {
    variety: {
      id: `id-${slug}`,
      slug,
      nameFa,
      nameEn: null,
      grainType,
      isImported: false,
      summaryFa: `${nameFa} اصیل شمال`,
      descriptionFa: null,
      attributes: {},
      heroImageUrl: null,
      galleryImageUrls: [],
      sortOrder: 0,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    fromPricePerKgRial: 3_000_000,
    minPackPriceRial: 15_000_000,
    maxPackPriceRial: 30_000_000,
    availablePackSizesG: packs,
    latestHarvestYear: 1405,
    inStock,
  };
}

describe("SEO categories and guide-to-product bridge", () => {
  const sampleCatalog: VarietyCard[] = [
    cardFixture("domsiah", "دمسیاه", "long", true, [500, 10000]),
    cardFixture("fajr-sort-1405", "فجر سورتینگ", "long", true, [5000, 10000]),
    cardFixture("domsiah-broken-rice", "نیم‌دانه دمسیاه", "nim_daneh", true, [5000]),
  ];

  it("matches domsiah vs fajr vs nim-daneh categories accurately without cross-contamination", () => {
    expect(getRiceCategoryBySlug("domsiah")!.matches(sampleCatalog[0]!)).toBe(true);
    expect(getRiceCategoryBySlug("domsiah")!.matches(sampleCatalog[2]!)).toBe(false);

    expect(getRiceCategoryBySlug("fajr-va-neda")!.matches(sampleCatalog[1]!)).toBe(true);
    expect(getRiceCategoryBySlug("nim-daneh")!.matches(sampleCatalog[2]!)).toBe(true);
    expect(RICE_CATEGORIES.length).toBeGreaterThanOrEqual(5);
  });

  it("maps legacy homepage filter query params cleanly to SEO category slugs", () => {
    expect(categorySlugFromQuery({ grain: "tarom" })).toBe("tarom-hashemi");
    expect(categorySlugFromQuery({ cycle: "second" })).toBe("second-crop");
    expect(categorySlugFromQuery({ grain: "domsiah" })).toBe("domsiah");
    expect(categorySlugFromQuery({ grain: "broken" })).toBe("nim-daneh");
    expect(categorySlugFromQuery({})).toBeNull();
  });

  it("ranks domsiah first for the domsiah editorial guide and provides visible FAQs", () => {
    const picked = matchVarietiesForGuide(
      {
        slug: "domsiah-rice-complete-profile",
        title: "برنج صدری دمسیاه گیلان",
        summary: "عطر طبیعی و پخت نرم",
        category: "انواع برنج ایرانی",
      },
      sampleCatalog,
      2,
    );
    expect(picked[0]?.variety.slug).toBe("domsiah");

    const faqs = buildGuideFaqs({
      slug: "domsiah-rice-complete-profile",
      title: "برنج صدری دمسیاه گیلان",
      category: "انواع برنج ایرانی",
    });
    expect(faqs.length).toBeGreaterThanOrEqual(2);
  });
});
