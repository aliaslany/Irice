import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, type Transaction } from "../../db/client";
import { coupons, lots, orders, packagingOptions, shippingMethods, shippingZones, skus } from "../../db/schema/index";
import { syncMissingLotSkus } from "./packaging-sync";

/** Session-local copies exercise real PostgreSQL while preserving all fixtures. */
async function isolatedTables(tx: Transaction) {
  for (const table of ["lots", "skus", "packaging_options", "shipping_methods", "shipping_zones", "coupons", "orders"]) {
    await tx.execute(sql.raw(`CREATE TEMP TABLE "${table}" (LIKE public."${table}" INCLUDING ALL) ON COMMIT DROP`));
  }
}

async function fixtureLot(tx: Transaction, status: "active" | "archived" = "active") {
  const [lot] = await tx.insert(lots).values({
    varietyId: randomUUID(), code: "SYNC-TEST", originProvince: "گیلان", originCity: "رشت",
    harvestYear: 1405, grade: "momtaz", status, pricePerKgRial: 3_333_333, quantityOnHandG: 100_000,
  }).returning();
  return lot!;
}

async function applyConfigurationMigration(tx: Transaction) {
  const migration = await readFile(new URL("../../../drizzle/0015_storefront_configuration.sql", import.meta.url), "utf8");
  for (const statement of migration.split("--> statement-breakpoint")) {
    if (statement.trim()) await tx.execute(sql.raw(statement));
  }
}

describe("additive packaging synchronization", () => {
  it("adds missing weights once and preserves manual, inactive and deleted SKUs", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const lot = await fixtureLot(tx);
      await tx.insert(packagingOptions).values([350, 1000, 5000, 10000, 20000].map((weightG) => ({
        nameFa: `بسته ${weightG}`, weightG, defaultPackagingFeeRial: 150_000,
      })));
      await tx.insert(skus).values([
        { lotId: lot.id, packSizeG: 1000, priceRial: 1_230_000, packagingFeeRial: 77_000, barcode: "MANUAL" },
        { lotId: lot.id, packSizeG: 5000, priceRial: 2_000_000, deletedAt: new Date() },
        { lotId: lot.id, packSizeG: 10000, priceRial: 4_000_000, isActive: false },
      ]);

      expect(await syncMissingLotSkus(tx, lot.id)).toEqual({ created: 2, unchanged: 3 });
      expect(await syncMissingLotSkus(tx, lot.id)).toEqual({ created: 0, unchanged: 5 });
      const rows = await tx.select().from(skus);
      expect(rows).toHaveLength(5);
      expect(rows.find((row) => row.packSizeG === 350)).toMatchObject({ priceRial: 1_320_000, packagingFeeRial: 150_000, isActive: true });
      expect(rows.find((row) => row.packSizeG === 1000)).toMatchObject({ priceRial: 1_230_000, packagingFeeRial: 77_000, barcode: "MANUAL" });
      expect(rows.find((row) => row.packSizeG === 5000)?.deletedAt).toBeInstanceOf(Date);
      expect(rows.find((row) => row.packSizeG === 10000)?.isActive).toBe(false);
    });
  });

  it("respects disabled templates and does not invent defaults when none are active", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const lot = await fixtureLot(tx);
      await tx.insert(packagingOptions).values([
        { nameFa: "غیرفعال", weightG: 350, isActive: false },
        { nameFa: "حذف‌شده", weightG: 1000, deletedAt: new Date() },
      ]);
      expect(await syncMissingLotSkus(tx, lot.id)).toEqual({ created: 0, unchanged: 0 });
      expect(await tx.select().from(skus)).toHaveLength(0);
    });
  });

  it("does not create purchase options for archived or deleted lots", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const lot = await fixtureLot(tx, "archived");
      await expect(syncMissingLotSkus(tx, lot.id)).rejects.toMatchObject({ code: "LOT_UNAVAILABLE" });
      await tx.update(lots).set({ status: "active", deletedAt: new Date() }).where(eq(lots.id, lot.id));
      await expect(syncMissingLotSkus(tx, lot.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });
});

describe("storefront configuration migration", () => {
  it("persists the former visible defaults and backfills incomplete lots without overwriting prices", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const lot = await fixtureLot(tx);
      await tx.insert(skus).values({ lotId: lot.id, packSizeG: 1000, priceRial: 888_880, packagingFeeRial: 99_000 });
      await applyConfigurationMigration(tx);
      await applyConfigurationMigration(tx);

      expect(await tx.select().from(shippingMethods)).toHaveLength(5);
      expect(await tx.select().from(shippingZones)).toHaveLength(3);
      expect(await tx.select().from(packagingOptions)).toHaveLength(5);
      const rows = await tx.select().from(skus);
      expect(rows).toHaveLength(5);
      expect(rows.find((row) => row.packSizeG === 1000)).toMatchObject({ priceRial: 888_880, packagingFeeRial: 99_000 });
      expect(rows.find((row) => row.packSizeG === 350)?.priceRial).toBe(1_320_000);
      expect(await tx.select().from(shippingMethods).where(eq(shippingMethods.code, "tipax"))).toMatchObject([
        { extraBaseFeeRial: 80_000, extraPerKgRial: 4_000 },
      ]);
    });
  });

  it("does not resurrect deliberately disabled/deleted configuration or backfill hidden lots", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const lot = await fixtureLot(tx, "archived");
      await tx.insert(shippingMethods).values({ code: "tipax", titleFa: "تیپاکس سفارشی", subtitleFa: "تنظیم مدیر", badgeFa: "", estimatedDays: "", extraBaseFeeRial: 0, isActive: false, deletedAt: new Date() });
      await tx.insert(shippingZones).values({ code: "north", labelFa: "تعرفه اختصاصی", provincesFa: "گیلان", baseFeeRial: 999, isActive: false });
      await tx.insert(packagingOptions).values({ nameFa: "بسته سفارشی", weightG: 1500, defaultPackagingFeeRial: 777 });
      await applyConfigurationMigration(tx);

      expect(await tx.select().from(shippingMethods)).toMatchObject([{ titleFa: "تیپاکس سفارشی", extraBaseFeeRial: 0, isActive: false }]);
      expect(await tx.select().from(shippingZones)).toMatchObject([{ baseFeeRial: 999, isActive: false }]);
      expect(await tx.select().from(packagingOptions)).toMatchObject([{ weightG: 1500, defaultPackagingFeeRial: 777 }]);
      expect(await tx.select().from(skus).where(eq(skus.lotId, lot.id))).toHaveLength(0);
    });
  });

  it("reconciles coupon usage from paid orders while excluding unpaid and cancelled attempts", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const [coupon] = await tx.insert(coupons).values({ code: "PAID-ONLY", discountType: "percentage", discountValue: 10, usageCount: 99 }).returning();
      const statuses = ["pending_payment", "payment_failed", "cancelled", "paid", "fulfilled", "returned"] as const;
      await tx.insert(orders).values(statuses.map((status, i) => ({
        orderNumber: `SYNC-${i}`, customerId: randomUUID(), couponId: coupon!.id,
        shipRecipientName: "آزمایشی", shipRecipientMobile: "09120000000", shipProvince: "گیلان", shipCity: "رشت", shipLine1: "نشانی",
        status, subtotalRial: 100_000, shippingFeeRial: 0, totalRial: 90_000, totalWeightG: 1000,
      })));
      await applyConfigurationMigration(tx);
      const [updated] = await tx.select().from(coupons).where(and(eq(coupons.id, coupon!.id), eq(coupons.code, "PAID-ONLY")));
      expect(updated?.usageCount).toBe(3);
    });
  });
});
