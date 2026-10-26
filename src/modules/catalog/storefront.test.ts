import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Lot, Sku, Variety } from "../../db/schema/index";
import type { LotPassport, VarietyCard, VarietyDetail } from "./queries";

const reads = vi.hoisted(() => ({
  getLotPassport: vi.fn(), getVarietyBySlug: vi.fn(), getVarietyRedirectSlug: vi.fn(), listVarietyCards: vi.fn(),
}));
vi.mock("./queries", () => ({ ...reads, getPublishedHomeGallery: async () => [], getActiveProductBadges: async () => [] }));
vi.mock("../reviews/reviews", () => ({
  getVarietyReviewSummary: async () => ({ reviewCount: 0, averageRating: null }),
  listVarietyReviews: async () => [], canReview: async () => false,
}));
vi.mock("../../app/lib/session", () => ({ getCurrentCustomer: async () => null }));
vi.mock("../../components/AddToCartButton", () => ({ AddToCartButton: () => "purchase-button" }));
import HomePage from "../../app/page";
import VarietyPage from "../../app/rice/[slug]/page";
import LotPassportPage from "../../app/lot/[code]/page";

const timestamp = new Date("2026-10-25T00:00:00Z");
const variety: Variety = {
  id: "variety", slug: "test-rice", nameFa: "برنج تست", nameEn: null, grainType: "nim_daneh",
  isImported: false, summaryFa: null, descriptionFa: null, attributes: {}, heroImageUrl: null,
  galleryImageUrls: [], sortOrder: 0, isPublished: true, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
};
const lot: Lot = {
  id: "lot", varietyId: variety.id, code: "LOT-1405", originProvince: "گیلان", originCity: "رشت",
  millName: null, harvestYear: 1405, cropCycle: "first", grade: "momtaz", moisturePct: null, brokenGrainPct: null,
  pricePerKgRial: 100_000, costPerKgRial: null, quantityOnHandG: 10_000, quantityReservedG: 0, status: "active",
  receivedAt: timestamp, notes: null, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
};
const sku: Sku = {
  id: "sku", lotId: lot.id, packSizeG: 1500, priceRial: 150_000, packagingFeeRial: 0, barcode: null,
  isActive: true, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  reads.getLotPassport.mockResolvedValue({ lot, variety, skus: [sku], certificates: [], priceHistory: [], media: [] } satisfies LotPassport);
  reads.getVarietyBySlug.mockResolvedValue({ variety, lots: [{ lot, skus: [sku] }] } satisfies VarietyDetail);
  reads.getVarietyRedirectSlug.mockResolvedValue(null);
  reads.listVarietyCards.mockResolvedValue([{
    variety, fromPricePerKgRial: lot.pricePerKgRial, minPackPriceRial: sku.priceRial,
    availablePackSizesG: [sku.packSizeG], latestHarvestYear: 1405, inStock: true,
  }] satisfies VarietyCard[]);
});

describe("storefront evidence and available packaging", () => {
  it("shows the broken-grain label and the actual fractional kilo weight on the home card", async () => {
    const html = renderToStaticMarkup(await HomePage({}));
    expect(html).toContain("نیم‌دانه");
    expect(html).not.toContain("دانه متوسط");
    expect(html).toContain("۱٫۵ کیلوگرم");
  });

  it("offers only the configured weights without promising an unavailable trial sample", async () => {
    const html = renderToStaticMarkup(await VarietyPage({ params: Promise.resolve({ slug: variety.slug }) }));
    expect(html).toContain("۱٫۵ کیلوگرم");
    expect(html).not.toContain("امکان سفارش بسته نمونه آزمایشی");
    expect(html).not.toContain("۳۵۰ گرمی");
    expect(html).toContain("purchase-button");
  });

  it("discloses absent public certificates and sends buyers to the product instead of promising this lot", async () => {
    const html = renderToStaticMarkup(await LotPassportPage({ params: Promise.resolve({ code: lot.code }) }));
    expect(html).toContain("هنوز گواهی یا گزارش آزمایشگاهی عمومی");
    expect(html).not.toContain("purchase-button");
    expect(html).not.toContain("تضمین انطباق ۱۰۰٪");
    expect(html).toContain("مشاهده بسته‌های قابل خرید محصول");
    expect(html).toContain("ممکن است با این شناسنامه متفاوت باشد");
  });

  it.each([
    { name: "unpublished variety", variety: { ...variety, isPublished: false }, lot },
    { name: "deleted variety", variety: { ...variety, deletedAt: timestamp }, lot },
    { name: "deleted lot", variety, lot: { ...lot, deletedAt: timestamp } },
    { name: "reserved stock", variety, lot: { ...lot, quantityReservedG: lot.quantityOnHandG } },
    { name: "quarantined lot", variety, lot: { ...lot, status: "quarantined" as const } },
  ])("retains the passport but removes purchasing for $name", async (fixture) => {
    reads.getLotPassport.mockResolvedValue({ ...fixture, skus: [sku], certificates: [], priceHistory: [], media: [] });
    const html = renderToStaticMarkup(await LotPassportPage({ params: Promise.resolve({ code: lot.code }) }));
    expect(html).toContain(lot.code);
    expect(html).not.toContain("مشاهده بسته‌های قابل خرید محصول");
    expect(html).not.toContain("purchase-button");
    if (!fixture.variety.isPublished || fixture.variety.deletedAt) expect(html).not.toContain(`/rice/${fixture.variety.slug}`);
  });
});
