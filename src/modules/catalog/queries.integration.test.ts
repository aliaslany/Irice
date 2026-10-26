import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { lots, skus, varieties } from "../../db/schema/index";
import { grams } from "../../globals/weight";
import { resolveCartLines } from "../cart/queries";
import { getLotPassport, getVarietyBySlug, listVarietyCards } from "./queries";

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
});
