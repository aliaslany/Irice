import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, type Transaction } from "../../db/client";
import { carts, cartItems, customers, lots, skus, varieties, pickupLocations, pickupLocationInventory, shippingMethods, orders, stockReservations } from "../../db/schema/index";
import { previewCheckoutItems } from "./preview";

async function fixtures(tx: Transaction) {
  for (const table of ["carts", "cart_items", "customers", "lots", "skus", "varieties", "pickup_locations", "pickup_location_inventory", "shipping_methods", "orders", "stock_reservations"]) {
    await tx.execute(sql.raw(`CREATE TEMP TABLE "${table}" (LIKE public."${table}" INCLUDING ALL) ON COMMIT DROP`));
  }
  const [customer] = await tx.insert(customers).values({ mobile: "09120000000", pointsBalanceCache: 10_000 }).returning();
  const [variety] = await tx.insert(varieties).values({ slug: "quote-rice", nameFa: "برنج قیمت مرکز", grainType: "long", isPublished: true }).returning();
  const [cart] = await tx.insert(carts).values({ cartToken: randomUUID(), customerId: customer!.id }).returning();
  await tx.insert(cartItems).values({ cartId: cart!.id, varietyId: variety!.id, packSizeG: 1000, quantity: 1 });
  const lotDefaults = { varietyId: variety!.id, originProvince: "گیلان", originCity: "تالش", grade: "momtaz" as const, pricePerKgRial: 1_000_000, quantityOnHandG: 10_000, status: "active" as const };
  const [oldLot, newLot] = await tx.insert(lots).values([{ ...lotDefaults, code: "QUOTE-OLD", harvestYear: 1405 }, { ...lotDefaults, code: "QUOTE-NEW", harvestYear: 1406 }]).returning();
  await tx.insert(skus).values([{ lotId: oldLot!.id, packSizeG: 1000, priceRial: 1_000_000 }, { lotId: newLot!.id, packSizeG: 1000, priceRial: 2_000_000 }]);
  const [center] = await tx.insert(pickupLocations).values({ titleFa: "مرکز محموله جدید", addressFa: "نشانی محلی", province: "گیلان", city: "تالش", phone: "09120000000", operatingHoursFa: "۹ تا ۱۷", isActive: true }).returning();
  await tx.insert(pickupLocationInventory).values({ pickupLocationId: center!.id, lotId: newLot!.id, quantityOnHandG: 1000 });
  await tx.insert(shippingMethods).values({ code: "in_person", titleFa: "حضوری", subtitleFa: "مرکز", badgeFa: "حضوری", estimatedDays: "امروز", isActive: true });
  return { customer: customer!, variety: variety!, cart: cart!, oldLot: oldLot!, newLot: newLot!, center: center! };
}

describe("checkout item price preview", () => {
  it("shows the center's different price and recomputes the loyalty cap without creating an order or reservation", async () => {
    await db.transaction(async (tx) => {
      const fx = await fixtures(tx);
      expect(await previewCheckoutItems(fx.cart.id, fx.customer.id, undefined, tx)).toMatchObject({ subtotalRial: 1_000_000, maxPoints: 600, maxDiscountRial: 300_000 });
      expect(await previewCheckoutItems(fx.cart.id, fx.customer.id, fx.center.id, tx)).toMatchObject({
        subtotalRial: 2_000_000, totalWeightG: 1000, maxPoints: 1200, maxDiscountRial: 600_000,
        lines: [{ varietyNameFa: "برنج قیمت مرکز", lotCode: "QUOTE-NEW", packs: 1, unitPriceRial: 2_000_000, lineTotalRial: 2_000_000 }],
      });
      expect(await tx.select().from(orders)).toHaveLength(0);
      expect(await tx.select().from(stockReservations)).toHaveLength(0);
      expect((await tx.select().from(lots)).every((row) => row.quantityReservedG === 0)).toBe(true);
    });
  });

  it("quotes the weighted total when FEFO must use more than one lot", async () => {
    await db.transaction(async (tx) => {
      const fx = await fixtures(tx);
      await tx.update(lots).set({ quantityOnHandG: 1000 }).where(eq(lots.id, fx.oldLot.id));
      await tx.update(cartItems).set({ quantity: 2 }).where(eq(cartItems.cartId, fx.cart.id));
      const quote = await previewCheckoutItems(fx.cart.id, fx.customer.id, undefined, tx);
      expect(quote.subtotalRial).toBe(3_000_000);
      expect(quote.lines.map((line) => line.lotCode)).toEqual(["QUOTE-OLD", "QUOTE-NEW"]);
    });
  });

  it("subtracts another order's center reservation even though global stock is plentiful", async () => {
    await db.transaction(async (tx) => {
      const fx = await fixtures(tx);
      const [order] = await tx.insert(orders).values({ orderNumber: "QUOTE-HOLD", customerId: fx.customer.id,
        shipRecipientName: "مشتری", shipRecipientMobile: "09120000000", shipProvince: "گیلان", shipCity: "تالش", shipLine1: "نشانی",
        status: "pending_payment", deliveryMethod: "pickup", pickupLocationId: fx.center.id, subtotalRial: 2_000_000, shippingFeeRial: 0, totalRial: 2_000_000, totalWeightG: 1000 }).returning();
      await tx.insert(stockReservations).values({ lotId: fx.newLot.id, orderId: order!.id, quantityG: 1000, status: "active", idempotencyKey: "quote-center-hold", expiresAt: new Date(Date.now() + 60_000) });
      await tx.update(lots).set({ quantityReservedG: 1000 }).where(eq(lots.id, fx.newLot.id));
      await expect(previewCheckoutItems(fx.cart.id, fx.customer.id, fx.center.id, tx)).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    });
  });

  it("rejects disabled centers and foreign customer carts", async () => {
    await db.transaction(async (tx) => {
      const fx = await fixtures(tx);
      await tx.update(pickupLocations).set({ isActive: false }).where(eq(pickupLocations.id, fx.center.id));
      await expect(previewCheckoutItems(fx.cart.id, fx.customer.id, fx.center.id, tx)).rejects.toMatchObject({ code: "LOT_UNAVAILABLE" });
      await expect(previewCheckoutItems(fx.cart.id, randomUUID(), undefined, tx)).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
  });
});
