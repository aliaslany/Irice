import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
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
import HomePage, { generateMetadata as generateHomeMetadata } from "../../app/page";
import VarietyPage, { generateMetadata as generateVarietyMetadata } from "../../app/rice/[slug]/page";
import LotPassportPage from "../../app/lot/[code]/page";
import { BuyingGuideSection } from "../../components/BuyingGuideSection";
import { WholesaleSection } from "../../components/WholesaleSection";
import { HomeGallerySection } from "../../components/HomeGallerySection";
import { EnamadBadge } from "../../components/EnamadBadge";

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
    expect(html).not.toContain("پک تست پخت خانگی");
    expect(html).not.toContain("۳۵۰ گرمی");
    expect(html).toContain("purchase-button");
  });

  it("frames the home cooking test pack cleanly without misleading starting-price or inflated sample per-kg rates", async () => {
    const sampleSku: Sku = {
      id: "sku-500", lotId: lot.id, packSizeG: 500, priceRial: 2_550_000, packagingFeeRial: 450_000,
      barcode: null, isActive: true, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
    };
    const oneKgSku: Sku = {
      id: "sku-1000", lotId: lot.id, packSizeG: 1000, priceRial: 4_650_000, packagingFeeRial: 450_000,
      barcode: null, isActive: true, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
    };
    const tenKgSku: Sku = {
      id: "sku-10000", lotId: lot.id, packSizeG: 10000, priceRial: 42_000_000, packagingFeeRial: 0,
      barcode: null, isActive: true, createdAt: timestamp, updatedAt: timestamp, deletedAt: null,
    };

    reads.listVarietyCards.mockResolvedValue([{
      variety,
      fromPricePerKgRial: 4_200_000,
      minPackPriceRial: 2_550_000,
      maxPackPriceRial: 42_000_000,
      samplePackSizeG: 500,
      samplePackPriceRial: 2_550_000,
      minStandardPackSizeG: 1000,
      minStandardPackPriceRial: 4_650_000,
      maxStandardPackSizeG: 10000,
      bestStandardPerKgRial: 4_200_000,
      maxStandardPerKgRial: 4_650_000,
      largestPackSizeG: 10000,
      largestPackPerKgRial: 4_200_000,
      availablePackSizesG: [500, 1000, 10000],
      latestHarvestYear: 1405,
      inStock: true,
    }] satisfies VarietyCard[]);

    const homeHtml = renderToStaticMarkup(await HomePage({}));
    expect(homeHtml).toContain("پک تست پخت خانگی");
    expect(homeHtml).toContain("۲۵۵٬۰۰۰ تومان");
    expect(homeHtml).toContain("۴۲۰٬۰۰۰ تومان");
    expect(homeHtml).toContain("بر اساس کیسه");
    expect(homeHtml).toContain("۱۰ کیلوگرم");
    expect(homeHtml).toContain("ارسال پستی با هزینه اندک");
    expect(homeHtml).not.toContain("شروع از:");
    expect(homeHtml).toContain("فروش عمده و سازمانی (بالای ۱۰۰ کیلوگرم)");
    expect(homeHtml).toContain("tg://resolve?domain=aliaslanik&amp;text=");

    reads.getVarietyBySlug.mockResolvedValue({
      variety,
      lots: [{ lot: { ...lot, pricePerKgRial: 4_200_000 }, skus: [sampleSku, oneKgSku, tenKgSku] }],
    } satisfies VarietyDetail);

    const productHtml = renderToStaticMarkup(
      await VarietyPage({
        params: Promise.resolve({ slug: variety.slug }),
        searchParams: Promise.resolve({ pack: "10000" }),
      }),
    );
    expect(productHtml).toContain("پک تست پخت خانگی");
    expect(productHtml).toContain("شامل برنج خالص + بسته‌بندی بهداشتی تست");
    expect(productHtml).not.toContain("۵۱۰٬۰۰۰ تومان");
    expect(productHtml).toContain("اقتصادی‌ترین");
    expect(productHtml).toContain("صرفه‌جویی");
    expect(productHtml).toContain("۴۵٬۰۰۰ تومان");
    expect(productHtml).toContain("قیمت اصلی (بر اساس کیسه");
    expect(productHtml).toContain("۱۰ کیلوگرم");
    expect(productHtml).toContain("وزن انتخاب‌شده");
    expect(productHtml).toContain("درخواست عمده در تلگرام (@aliaslanik)");
    expect(productHtml).toContain("tg://resolve?domain=aliaslanik&amp;text=");

    const meta = await generateVarietyMetadata({
      params: Promise.resolve({ slug: variety.slug }),
      searchParams: Promise.resolve({ pack: "10000" }),
    });
    expect(meta.other).toMatchObject({
      product_id: `${variety.id}-10000`,
      product_name: `${variety.nameFa} (کیسه ۱۰ کیلوگرم)`,
      product_price: "4200000",
      availability: "instock",
    });
    expect(meta.alternates?.canonical).toBe(`/rice/${variety.slug}`);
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

  it("renders customer buying guide peek at top of homepage and collapses low-frequency sections into snippets", async () => {
    const html = renderToStaticMarkup(await HomePage({}));

    // Customer buying guide snippet appears near top BEFORE the product card
    const guideIdx = html.indexOf("راهنمای مشتریان:");
    const productIdx = html.indexOf(variety.nameFa);
    expect(guideIdx).toBeGreaterThan(-1);
    expect(productIdx).toBeGreaterThan(guideIdx);
    expect(html).toContain("مشاهده جزئیات");
    expect(html).toContain('href="/guides"');

    // Wholesale section renders as a compact collapsed snippet by default (no inquiry form until expanded)
    expect(html).toContain("ثبت درخواست / استعلام عمده");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('id="wholesale-panel"');

    // Full variant of BuyingGuideSection preserves all stepper cards for /guides
    const fullGuideHtml = renderToStaticMarkup(createElement(BuyingGuideSection, { variant: "full" }));
    expect(fullGuideHtml).toContain("مراحل خرید از شالیزار تا منزل");
    expect(fullGuideHtml).toContain("گام 1 از ۵");

    // WholesaleSection with preselected defaultVarietySlug opens expanded panel
    const expandedWholesaleHtml = renderToStaticMarkup(
      createElement(WholesaleSection, {
        varieties: [{ slug: variety.slug, nameFa: variety.nameFa }],
        defaultVarietySlug: variety.slug,
        supportPhoneFa: "۰۹۹۱۷۵۴۰۳۵۰",
        supportPhoneTel: "tel:09917540350",
        supportEmail: "info@azdast.ir",
      }),
    );
    expect(expandedWholesaleHtml).toContain('id="wholesale-panel"');
    expect(expandedWholesaleHtml).toContain("بستن فرم عمده");

    // HomeGallerySection renders compact snippet bar by default and collapses full cards until toggled
    const compactGalleryHtml = renderToStaticMarkup(
      createElement(HomeGallerySection, {
        items: [{
          id: "g1", titleFa: "برداشت سنتی", descriptionFa: "توضیح تست",
          mediaType: "image", mediaUrl: "/img.jpg", thumbnailUrl: null,
          sortOrder: 0, isPublished: true, createdAt: timestamp, deletedAt: null,
        }],
      }),
    );
    expect(compactGalleryHtml).toContain("مشاهده گالری");
    expect(compactGalleryHtml).toContain('aria-expanded="false"');
    expect(compactGalleryHtml).not.toContain("توضیح تست");

    // EnamadBadge supports compact rendering beside contact phone numbers while keeping official seal attributes
    const compactBadgeHtml = renderToStaticMarkup(createElement(EnamadBadge, { compact: true }));
    expect(compactBadgeHtml).toContain("اینماد");
    expect(compactBadgeHtml).toContain("h-[68px] w-[68px]");
  });

  it("prefixes برنج in homepage, cards, product headings, FAQs, and metadata when omitted without duplicating existing برنج", async () => {
    const shahdane: Variety = {
      ...variety,
      id: "var-fajr",
      slug: "shahdane-fajr",
      nameFa: "شاهدانه فجر سوزنی (سورت شده)",
      descriptionFa: "برنج خوش‌پخت.",
    };
    const tenKgSku: Sku = {
      id: "sku-10000",
      lotId: lot.id,
      packSizeG: 10000,
      priceRial: 42_000_000,
      packagingFeeRial: 0,
      barcode: null,
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    };

    reads.listVarietyCards.mockResolvedValue([
      {
        variety: shahdane,
        fromPricePerKgRial: 4_200_000,
        minPackPriceRial: tenKgSku.priceRial,
        availablePackSizesG: [tenKgSku.packSizeG],
        latestHarvestYear: 1405,
        inStock: true,
      },
      {
        variety,
        fromPricePerKgRial: lot.pricePerKgRial,
        minPackPriceRial: sku.priceRial,
        availablePackSizesG: [sku.packSizeG],
        latestHarvestYear: 1405,
        inStock: true,
      },
    ] satisfies VarietyCard[]);

    const homeHtml = renderToStaticMarkup(await HomePage({}));
    expect(homeHtml).toContain(">برنج شاهدانه فجر سوزنی (سورت شده)<");
    expect(homeHtml).toContain(">برنج تست<");
    expect(homeHtml).not.toContain("برنج برنج تست");

    const homeMeta = await generateHomeMetadata({});
    expect(homeMeta.description).toContain("برنج شاهدانه فجر سوزنی (سورت شده)");
    expect(homeMeta.keywords).toContain("خرید برنج شاهدانه فجر سوزنی (سورت شده)");
    expect(homeMeta.keywords).toContain("برنج تست");
    expect(homeMeta.keywords).toContain("خرید برنج تست");
    expect(homeMeta.keywords).not.toContain("برنج برنج تست");

    reads.getVarietyBySlug.mockResolvedValue({
      variety: shahdane,
      lots: [{ lot: { ...lot, varietyId: shahdane.id }, skus: [tenKgSku] }],
    } satisfies VarietyDetail);

    const fajrHtml = renderToStaticMarkup(
      await VarietyPage({ params: Promise.resolve({ slug: shahdane.slug }) }),
    );
    expect(fajrHtml).toContain('<h1 class="text-3xl font-bold">برنج شاهدانه فجر سوزنی (سورت شده)</h1>');
    expect(fajrHtml).toContain("درباره برنج شاهدانه فجر سوزنی (سورت شده)");
    expect(fajrHtml).toContain("خاستگاه و سال برداشت برنج شاهدانه فجر سوزنی (سورت شده) چیست؟");

    const fajrBaseMeta = await generateVarietyMetadata({
      params: Promise.resolve({ slug: shahdane.slug }),
    });
    expect(fajrBaseMeta.title).toBe("خرید برنج شاهدانه فجر سوزنی (سورت شده)");
    expect(fajrBaseMeta.other?.product_name).toBe("برنج شاهدانه فجر سوزنی (سورت شده)");

    const fajrPackMeta = await generateVarietyMetadata({
      params: Promise.resolve({ slug: shahdane.slug }),
      searchParams: Promise.resolve({ pack: "10000" }),
    });
    expect(fajrPackMeta.other?.product_name).toBe("برنج شاهدانه فجر سوزنی (سورت شده) (کیسه ۱۰ کیلوگرم)");

    reads.getVarietyBySlug.mockResolvedValue({
      variety: { ...variety, descriptionFa: "توضیح." },
      lots: [{ lot, skus: [sku] }],
    } satisfies VarietyDetail);

    const prefixedHtml = renderToStaticMarkup(
      await VarietyPage({ params: Promise.resolve({ slug: variety.slug }) }),
    );
    expect(prefixedHtml).toContain('<h1 class="text-3xl font-bold">برنج تست</h1>');
    expect(prefixedHtml).toContain("درباره برنج تست");
    expect(prefixedHtml).not.toContain("برنج برنج تست");

    const prefixedMeta = await generateVarietyMetadata({
      params: Promise.resolve({ slug: variety.slug }),
    });
    expect(prefixedMeta.title).toBe("خرید برنج تست");
  });

  it("adds internal category and sibling variety links on product pages and sets noindex on ?search= queries", async () => {
    const secondVariety: Variety = {
      ...variety,
      id: "var-2",
      slug: "tarom-hashemi",
      nameFa: "طارم هاشمی",
      grainType: "long",
    };
    reads.listVarietyCards.mockResolvedValue([
      {
        variety,
        fromPricePerKgRial: lot.pricePerKgRial,
        minPackPriceRial: sku.priceRial,
        availablePackSizesG: [sku.packSizeG],
        latestHarvestYear: 1405,
        inStock: true,
      },
      {
        variety: secondVariety,
        fromPricePerKgRial: 6_000_000,
        minPackPriceRial: 30_000_000,
        availablePackSizesG: [5000],
        latestHarvestYear: 1405,
        inStock: true,
      },
    ] satisfies VarietyCard[]);

    const html = renderToStaticMarkup(
      await VarietyPage({ params: Promise.resolve({ slug: variety.slug }) }),
    );
    expect(html).toContain('href="/category/nim-daneh"');
    expect(html).toContain('href="/rice/tarom-hashemi"');
    expect(html).toContain("برنج طارم هاشمی");

    const searchMeta = await generateHomeMetadata({
      searchParams: Promise.resolve({ search: "هاشمی" }),
    });
    expect(searchMeta.robots).toEqual({ index: false, follow: true });
    expect(searchMeta.alternates?.canonical).toBe("/");
  });
});
