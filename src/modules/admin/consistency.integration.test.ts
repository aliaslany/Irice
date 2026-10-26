import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { coupons, lots, packagingOptions, skus, varieties } from "../../db/schema/index";
import { LEGACY_ADMIN } from "./accounts";
import {
  createConsoleLot, createConsoleOrder, createConsolePackagingOption,
  createConsolePayment, createConsoleReturn, updateConsoleRecord,
} from "./console-data";

async function resetDb() {
  await db.execute(`truncate table admin_audit_logs, packaging_options, skus,
    lots, varieties, coupons restart identity cascade`);
}
beforeEach(resetDb);
afterAll(resetDb);

async function activeLot() {
  const [variety] = await db.insert(varieties).values({ slug: "consistency", nameFa: "برنج", grainType: "long", isPublished: true }).returning();
  return createConsoleLot({
    varietyId: variety!.id, code: "CONSISTENCY", originProvince: "گیلان", originCity: "رشت",
    harvestYear: 1405, cropCycle: "first", grade: "momtaz", pricePerKgRial: 1_000_000,
    quantityOnHandG: 100_000, status: "active",
  }, LEGACY_ADMIN);
}

describe("admin persisted storefront consistency", () => {
  it("creates newly configured weights for a partially configured lot without overwriting its existing price", async () => {
    await createConsolePackagingOption({ nameFa: "یک کیلویی", weightG: 1000, defaultPackagingFeeRial: 100_000 }, LEGACY_ADMIN);
    const lot = await activeLot();
    await db.update(skus).set({ priceRial: 1_234_000 }).where(eq(skus.lotId, lot.id));
    await createConsolePackagingOption({ nameFa: "بسته نمونه", weightG: 350, defaultPackagingFeeRial: 50_000 }, LEGACY_ADMIN);
    const rows = await db.select().from(skus).where(eq(skus.lotId, lot.id));
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.packSizeG === 1000)?.priceRial).toBe(1_234_000);
    expect(rows.find((row) => row.packSizeG === 350)?.priceRial).toBe(400_000);
  });

  it("does not invent fallback SKUs when every packaging definition is disabled", async () => {
    await createConsolePackagingOption({ nameFa: "بسته غیرفعال", weightG: 1000, isActive: false }, LEGACY_ADMIN);
    const lot = await activeLot();
    expect(await db.select().from(skus).where(eq(skus.lotId, lot.id))).toHaveLength(0);
  });

  it("backfills a newly activated definition and preserves earlier inactive SKUs", async () => {
    const lot = await activeLot();
    const pack = await createConsolePackagingOption({ nameFa: "یک کیلویی", weightG: 1000, isActive: false }, LEGACY_ADMIN);
    await updateConsoleRecord("packaging_options", pack.id, { isActive: true }, LEGACY_ADMIN);
    const [sku] = await db.select().from(skus).where(eq(skus.lotId, lot.id));
    expect(sku?.isActive).toBe(true);
    await db.update(skus).set({ isActive: false }).where(eq(skus.id, sku!.id));
    await updateConsoleRecord("lots", lot.id, { originCity: "تالش" }, LEGACY_ADMIN);
    const [after] = await db.select().from(skus).where(eq(skus.id, sku!.id));
    expect(after?.isActive).toBe(false);
  });

  it("validates a partial coupon edit against its persisted type and value", async () => {
    const [coupon] = await db.insert(coupons).values({ code: "FIRST", discountType: "percentage", discountValue: 10 }).returning();
    await expect(updateConsoleRecord("coupons", coupon!.id, { discountValue: 150 }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    const [after] = await db.select().from(coupons).where(eq(coupons.id, coupon!.id));
    expect(after?.discountValue).toBe(10);
  });

  it("rejects direct transactional-status edits before touching an unknown record", async () => {
    const id = "964538b3-0fa9-48ad-b2eb-676ec244c025";
    for (const resource of ["orders", "payments", "returns"] as const) {
      await expect(updateConsoleRecord(resource, id, { status: "paid" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    }
    const common = { customerId: id, shipRecipientName: "گیرنده", shipRecipientMobile: "09120000000", shipProvince: "گیلان", shipCity: "رشت", shipLine1: "نشانی", subtotalRial: 100000, totalRial: 100000, totalWeightG: 1000 };
    await expect(createConsoleOrder({ ...common, status: "paid" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createConsolePayment({ orderId: id, provider: "card_to_card", amountRial: 100000, status: "paid" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createConsoleReturn({ orderId: id, customerId: id, reason: "درخواست", status: "completed" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("rejects recounts below the order reservation ledger", async () => {
    const lot = await activeLot();
    await db.update(lots).set({ quantityReservedG: 5000 }).where(eq(lots.id, lot.id));
    await expect(updateConsoleRecord("lots", lot.id, { quantityOnHandG: 4000 }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    const [after] = await db.select().from(lots).where(eq(lots.id, lot.id));
    expect(after?.quantityOnHandG).toBe(100000);
  });
});
