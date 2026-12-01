import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { lots, skus, varieties, lotCertificates } from "../../db/schema/index";
import { grams } from "../../globals/weight";
import { resolveCartLines } from "../cart/queries";
import { getLotPassport, getVarietyBySlug, getVarietyRedirectSlug, listVarietyCards, listPublicRoutes, listTorobProducts } from "./queries";

async function resetDb() {
  await db.execute("truncate table lots, varieties restart identity cascade");
}
beforeEach(resetDb);
afterAll(resetDb);

async function fixture(stockG = 10_000) {
  const [variety] = await db.insert(varieties).values({
    slug: "sellability-test", nameFa: "برنج آزمون", grainType: "long", isPublished: true,
  }).returning();
  const [lot] = await db.insert(lots).values({
    varietyId: variety!.id, code: "PUBLIC-1405", originProvince: "گیلان", originCity: "رشت",
    harvestYear: 1405, grade: "momtaz", pricePerKgRial: 100_000, quantityOnHandG: stockG, status: "active",
  }).returning();
  const [sku] = await db.insert(skus).values({ lotId: lot!.id, packSizeG: 1000, priceRial: 100_000, isActive: true }).returning();
  return { variety: variety!, lot: lot!, sku: sku! };
}

async function cartLine(varietyId: string, weightG = 1000) {
  return (await resolveCartLines([{ id: "unpersisted-cart-line", varietyId, packSizeG: grams(weightG), quantity: 1 }]))[0]!;
}

describe("catalog and cart use current sellability while keeping historical passports", () => {
  it("keeps old product URLs tied to the same product across multiple renames and rename-back", async () => {
    const { variety } = await fixture();
    await db.update(varieties).set({ slug: "renamed-once" }).where(eq(varieties.id, variety.id));
    await db.update(varieties).set({ slug: "renamed-twice" }).where(eq(varieties.id, variety.id));
    expect(await getVarietyRedirectSlug(variety.slug)).toBe("renamed-twice");
    expect(await getVarietyRedirectSlug("renamed-once")).toBe("renamed-twice");
    await db.update(varieties).set({ slug: variety.slug }).where(eq(varieties.id, variety.id));
    expect(await getVarietyRedirectSlug(variety.slug)).toBeNull();
    expect(await getVarietyRedirectSlug("renamed-twice")).toBe(variety.slug);
  });

  it("does not redirect old URLs to a product that has been hidden or deleted", async () => {
    const { variety } = await fixture();
    await db.update(varieties).set({ slug: "renamed", isPublished: false }).where(eq(varieties.id, variety.id));
    expect(await getVarietyRedirectSlug(variety.slug)).toBeNull();
    await db.update(varieties).set({ isPublished: true, deletedAt: new Date() }).where(eq(varieties.id, variety.id));
    expect(await getVarietyRedirectSlug(variety.slug)).toBeNull();
  });

  it("prevents another product from taking a saved URL", async () => {
    const { variety } = await fixture();
    await db.update(varieties).set({ slug: "new-canonical" }).where(eq(varieties.id, variety.id));
    await expect(db.insert(varieties).values({ slug: variety.slug, nameFa: "محصول دیگر", grainType: "long" })).rejects.toThrow();
    expect(await getVarietyRedirectSlug(variety.slug)).toBe("new-canonical");
  });

  it("excludes demo products and passports from the sitemap without breaking historical reads", async () => {
    const { variety, lot } = await fixture();
    await db.update(varieties).set({ slug: "demo-test-rice" }).where(eq(varieties.id, variety.id));
    await db.update(lots).set({ code: "DEMO-PUBLIC-1405" }).where(eq(lots.id, lot.id));
    expect(await listPublicRoutes()).toEqual({ varieties: [], lotCodes: [] });
    expect((await getLotPassport("DEMO-PUBLIC-1405"))?.lot.id).toBe(lot.id);
  });

  it("keeps missing certificate records for admin repair while removing broken public download links", async () => {
    const { lot } = await fixture();
    await db.insert(lotCertificates).values({ lotId: lot.id, kind: "lab_analysis", issuer: "مثال قدیمی", issuedAt: new Date(), fileUrl: "/certificates/THM-1405-03-lab.pdf", isPublic: true });
    expect((await getLotPassport(lot.code))?.certificates).toHaveLength(0);
    expect(await db.select().from(lotCertificates).where(eq(lotCertificates.lotId, lot.id))).toHaveLength(1);
  });

  it.each(["unpublished", "deleted"] as const)("removes a %s variety from catalog and cart without deleting its passport", async (state) => {
    const { variety, lot } = await fixture();
    await db.update(varieties).set(state === "deleted" ? { deletedAt: new Date() } : { isPublished: false }).where(eq(varieties.id, variety.id));
    expect(await listVarietyCards()).toHaveLength(0);
    expect(await getVarietyBySlug(variety.slug)).toBeNull();
    expect(await cartLine(variety.id)).toMatchObject({ isAvailable: false, unitPriceRial: 0 });
    expect((await getLotPassport(lot.code))?.lot.id).toBe(lot.id);
  });

  it("excludes a soft-deleted active lot from sale but keeps its traceability page", async () => {
    const { variety, lot } = await fixture();
    await db.update(lots).set({ deletedAt: new Date() }).where(eq(lots.id, lot.id));
    expect((await listVarietyCards())[0]).toMatchObject({ inStock: false, availablePackSizesG: [], minPackPriceRial: null });
    expect((await getVarietyBySlug(variety.slug))?.lots).toHaveLength(0);
    expect((await cartLine(variety.id)).isAvailable).toBe(false);
    expect((await getLotPassport(lot.code))?.lot.id).toBe(lot.id);
  });

  it.each(["deleted", "inactive"] as const)("excludes a %s SKU from offers and cart availability", async (state) => {
    const { variety, lot, sku } = await fixture();
    await db.update(skus).set(state === "deleted" ? { deletedAt: new Date() } : { isActive: false }).where(eq(skus.id, sku.id));
    expect((await listVarietyCards())[0]).toMatchObject({ inStock: false, availablePackSizesG: [], minPackPriceRial: null });
    expect((await getVarietyBySlug(variety.slug))?.lots).toHaveLength(0);
    expect((await cartLine(variety.id)).isAvailable).toBe(false);
    expect((await getLotPassport(lot.code))?.skus).toHaveLength(0);
  });

  it("offers only pack weights covered by unreserved stock", async () => {
    const { variety, lot } = await fixture(1500);
    await db.update(lots).set({ quantityReservedG: 1000 }).where(eq(lots.id, lot.id));
    await db.insert(skus).values({ lotId: lot.id, packSizeG: 350, priceRial: 40_000, isActive: true });
    expect((await listVarietyCards())[0]).toMatchObject({ inStock: true, availablePackSizesG: [350], minPackPriceRial: 40_000 });
    expect((await getVarietyBySlug(variety.slug))?.lots[0]?.skus.map((row) => row.packSizeG)).toEqual([350]);
    expect((await cartLine(variety.id)).isAvailable).toBe(false);
    expect((await cartLine(variety.id, 350)).isAvailable).toBe(true);
  });

  it("does not quote an older lot that lacks enough grams for a single selected pack", async () => {
    const { variety, lot } = await fixture(500);
    const [newerLot] = await db.insert(lots).values({
      varietyId: variety.id, code: "NEWER-1406", originProvince: "گیلان", originCity: "رشت",
      harvestYear: 1406, grade: "momtaz", pricePerKgRial: 200_000, quantityOnHandG: 10_000, status: "active",
    }).returning();
    await db.insert(skus).values({ lotId: newerLot!.id, packSizeG: 1000, priceRial: 200_000, isActive: true });
    expect((await getVarietyBySlug(variety.slug))?.lots.map((entry) => entry.lot.code)).not.toContain(lot.code);
    expect(await cartLine(variety.id)).toMatchObject({ isAvailable: true, unitPriceRial: 200_000 });
  });

  it("separates sample pack pricing from standard per-kg bag metrics in variety cards", async () => {
    const { lot, sku } = await fixture(20_000);
    await db.update(lots).set({ pricePerKgRial: 4_200_000 }).where(eq(lots.id, lot.id));
    await db.update(skus).set({ priceRial: 4_650_000, packagingFeeRial: 450_000 }).where(eq(skus.id, sku.id));
    await db.insert(skus).values([
      { lotId: lot.id, packSizeG: 500, priceRial: 2_550_000, packagingFeeRial: 450_000, isActive: true },
      { lotId: lot.id, packSizeG: 10000, priceRial: 42_000_000, packagingFeeRial: 0, isActive: true },
    ]);

    const card = (await listVarietyCards())[0]!;
    expect(card).toMatchObject({
      inStock: true,
      minPackPriceRial: 2_550_000,
      samplePackSizeG: 500,
      samplePackPriceRial: 2_550_000,
      minStandardPackSizeG: 1000,
      minStandardPackPriceRial: 4_650_000,
      maxStandardPackSizeG: 10000,
      bestStandardPerKgRial: 4_200_000,
      maxStandardPerKgRial: 4_650_000,
      largestPackSizeG: 10000,
      largestPackPerKgRial: 4_200_000,
    });

    const torobOffers = await listTorobProducts();
    expect(torobOffers.map((o) => o.sku?.packSizeG)).toEqual([500, 1000, 10000]);
  });
});
