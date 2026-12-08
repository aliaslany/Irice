import { beforeEach, describe, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({
  getVarietyBySlug: vi.fn(),
  getVarietyRedirectSlug: vi.fn(),
  getLotPassport: vi.fn(),
  listVarietyCards: vi.fn(),
}));
vi.mock("../catalog/queries", () => ({
  ...reads,
  getActiveProductBadges: async () => [],
  getPublishedHomeGallery: async () => [],
}));
vi.mock("../reviews/reviews", () => ({ getVarietyReviewSummary: vi.fn(), listVarietyReviews: vi.fn(), canReview: vi.fn() }));
vi.mock("../../app/lib/session", () => ({
  getCurrentCustomer: async () => null,
  getCartSummary: async () => ({ cartId: null, lines: [], totals: { itemCount: 0, subtotalRial: 0 } }),
}));
vi.mock("../../components/AddToCartButton", () => ({ AddToCartButton: () => "purchase-button" }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("HTTP_404"); },
  permanentRedirect: (location: string) => { throw new Error(`HTTP_308:${location}`); },
}));
import { generateMetadata } from "../../app/rice/[slug]/page";
import HomePage from "../../app/page";
import LotPassportPage from "../../app/lot/[code]/page";
import { GET as getCartSummaryRoute } from "../../app/api/cart-summary/route";

beforeEach(() => {
  vi.clearAllMocks();
  reads.getVarietyBySlug.mockResolvedValue(null);
  reads.getVarietyRedirectSlug.mockResolvedValue(null);
  reads.getLotPassport.mockResolvedValue(null);
  reads.listVarietyCards.mockResolvedValue([]);
});

describe("renamed product metadata", () => {
  it("permanently redirects an old URL to its published current URL before rendering metadata", async () => {
    reads.getVarietyRedirectSlug.mockResolvedValue("fajr-sort-1405");
    await expect(generateMetadata({ params: Promise.resolve({ slug: "fajr" }) })).rejects.toThrow("HTTP_308:/rice/fajr-sort-1405");
  });
  it("returns a real not-found response for retired products with no relevant replacement", async () => {
    await expect(generateMetadata({ params: Promise.resolve({ slug: "hashemi" }) })).rejects.toThrow("HTTP_404");
  });
});

describe("SEO query redirects, deleted test lot 404, and cart-summary headers", () => {
  it("permanently redirects legacy ?grain= and ?cycle= homepage filters to /category/* pages", async () => {
    await expect(HomePage({ searchParams: Promise.resolve({ grain: "tarom" }) })).rejects.toThrow("HTTP_308:/category/tarom-hashemi");
    await expect(HomePage({ searchParams: Promise.resolve({ grain: "broken" }) })).rejects.toThrow("HTTP_308:/category/nim-daneh");
    await expect(HomePage({ searchParams: Promise.resolve({ cycle: "second" }) })).rejects.toThrow("HTTP_308:/category/second-crop");
    await expect(HomePage({ searchParams: Promise.resolve({ wholesaleVariety: "fajr-sort-1405" }) })).rejects.toThrow("HTTP_308:/#wholesale-fajr-sort-1405");
  });

  it("returns HTTP 404 for deleted test lot passports", async () => {
    const now = new Date("2026-11-18T00:00:00Z");
    reads.getLotPassport.mockResolvedValue({
      lot: {
        id: "lot-test",
        varietyId: "v1",
        code: "test",
        originProvince: "گلستان",
        originCity: "علی‌آباد",
        millName: null,
        harvestYear: 1404,
        cropCycle: "first",
        grade: "momtaz",
        moisturePct: null,
        brokenGrainPct: null,
        pricePerKgRial: 100_000,
        costPerKgRial: null,
        quantityOnHandG: 0,
        quantityReservedG: 0,
        status: "active",
        receivedAt: now,
        notes: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: now,
      },
      variety: { id: "v1", slug: "fajr", nameFa: "فجر", nameEn: null, grainType: "long", isImported: false, summaryFa: null, descriptionFa: null, attributes: {}, heroImageUrl: null, galleryImageUrls: [], sortOrder: 0, isPublished: true, createdAt: now, updatedAt: now, deletedAt: null },
      skus: [],
      certificates: [],
      priceHistory: [],
      media: [],
    });
    await expect(LotPassportPage({ params: Promise.resolve({ code: "test" }) })).rejects.toThrow("HTTP_404");
  });

  it("marks /api/cart-summary noindex and uncached", async () => {
    const res = await getCartSummaryRoute();
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
