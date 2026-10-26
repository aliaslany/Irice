import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { adminAuditLogs, customers, lots, orderLines, orders, payments, shippingMethods, shippingZones, skus, stockReservations, varieties } from "../../db/schema/index";
import { LEGACY_ADMIN } from "./accounts";
import { createConsoleOrder, createConsolePayment, fulfillConsoleOrder, verifyConsolePayment } from "./console-data";

async function resetDb() {
  await db.execute(`truncate table admin_audit_logs, loyalty_ledger, customer_badges, payments, stock_movements,
    stock_reservations, orders, customers, lots, varieties, shipping_methods, shipping_zones restart identity cascade`);
}
beforeEach(resetDb);
afterAll(resetDb);

async function fixture() {
  const [customer] = await db.insert(customers).values({ mobile: "09120000079", displayName: "مشتری ثبت دستی" }).returning();
  const [variety] = await db.insert(varieties).values({ slug: "manual-order-test", nameFa: "برنج آزمایشی", grainType: "long", isPublished: true }).returning();
  const [lot] = await db.insert(lots).values({ varietyId: variety!.id, code: "MANUAL-ORDER", originProvince: "گیلان", originCity: "رشت", harvestYear: 1405,
    grade: "momtaz", pricePerKgRial: 500000, quantityOnHandG: 100000, status: "active" }).returning();
  const skuRows = await db.insert(skus).values([
    { lotId: lot!.id, packSizeG: 1000, priceRial: 500000 },
    { lotId: lot!.id, packSizeG: 500, priceRial: 260000 },
  ]).returning();
  await db.insert(shippingMethods).values({ code: "post", titleFa: "پست آزمایشی", subtitleFa: "شرح", badgeFa: "پست", estimatedDays: "۲ روز",
    extraBaseFeeRial: 20000, extraPerKgRial: 2000 });
  await db.insert(shippingZones).values({ code: "north", labelFa: "شمال", provincesFa: "گیلان", baseFeeRial: 100000, perKgRial: 10000 });
  const input = { customerId: customer!.id, shipRecipientName: "گیرنده آزمایشی", shipRecipientMobile: "09120000079", shipProvince: "گیلان",
    shipCity: "رشت", shipLine1: "نشانی آزمایشی", shipPostalCode: "1234567890", shippingMethod: "post",
    items: [{ skuId: skuRows[0]!.id, packs: 2 }, { skuId: skuRows[1]!.id, packs: 1 }] };
  return { customer: customer!, variety: variety!, lot: lot!, skus: skuRows, input };
}

describe("manual administrator orders", () => {
  it("creates price/weight snapshots and stock holds, then supports bank verification and dispatch", async () => {
    const fx = await fixture();
    const order = await createConsoleOrder(fx.input, { ...LEGACY_ADMIN, role: "orders" });
    expect(order).toMatchObject({ status: "pending_payment", paymentMethod: "card_to_card", deliveryMethod: "shipping", shippingMethod: "post",
      subtotalRial: 1260000, shippingFeeRial: 150000, discountRial: 0, totalRial: 1410000, totalWeightG: 2500 });
    const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, order.id));
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => line.lineWeightG).sort((a, b) => a - b)).toEqual([500, 2000]);
    const [hold] = await db.select().from(stockReservations).where(eq(stockReservations.orderId, order.id));
    expect(hold).toMatchObject({ status: "active", quantityG: 2500 });
    expect(hold!.expiresAt.getTime() - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000);
    const [reserved] = await db.select().from(lots).where(eq(lots.id, fx.lot.id));
    expect(reserved).toMatchObject({ quantityOnHandG: 100000, quantityReservedG: 2500 });

    // A later catalog edit must not change the issued invoice or payment.
    await db.update(skus).set({ priceRial: 900000 }).where(eq(skus.id, fx.skus[0]!.id));
    const finance = { ...LEGACY_ADMIN, role: "finance" as const };
    const payment = await createConsolePayment({ orderId: order.id, provider: "card_to_card", amountRial: order.totalRial, refId: "MANUAL-BANK-REF" }, finance);
    await verifyConsolePayment(payment.id, finance);
    const [paid] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(paid).toMatchObject({ status: "paid", totalRial: 1410000 });
    const [sold] = await db.select().from(lots).where(eq(lots.id, fx.lot.id));
    expect(sold).toMatchObject({ quantityOnHandG: 97500, quantityReservedG: 0 });
    expect(await fulfillConsoleOrder(order.id, { ...LEGACY_ADMIN, role: "orders" })).toMatchObject({ status: "fulfilled", fulfilledAt: null });
    const audit = await db.select().from(adminAuditLogs).where(eq(adminAuditLogs.recordId, order.id));
    expect(audit.find((entry) => entry.action === "create")?.details).toMatchObject({ source: "manual", itemCount: 2, totalRial: 1410000 });
  });

  it("requires actual items and rejects editable total injection before creating an order", async () => {
    const fx = await fixture();
    const { items: _items, ...withoutItems } = fx.input;
    for (const input of [withoutItems, { ...fx.input, items: [] }, { ...fx.input, subtotalRial: 1, totalRial: 1, totalWeightG: 0 },
      { ...fx.input, items: [fx.input.items[0], fx.input.items[0]] }]) {
      await expect(createConsoleOrder(input, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    }
    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(stockReservations)).toHaveLength(0);
  });

  it.each(["sku", "lot", "variety", "customer", "method"])("refuses an unavailable %s without partial inventory or order writes", async (unavailable) => {
    const fx = await fixture();
    if (unavailable === "sku") await db.update(skus).set({ isActive: false }).where(eq(skus.id, fx.skus[0]!.id));
    if (unavailable === "lot") await db.update(lots).set({ status: "archived" }).where(eq(lots.id, fx.lot.id));
    if (unavailable === "variety") await db.update(varieties).set({ isPublished: false }).where(eq(varieties.id, fx.variety.id));
    if (unavailable === "customer") await db.update(customers).set({ deletedAt: new Date() }).where(eq(customers.id, fx.customer.id));
    if (unavailable === "method") await db.update(shippingMethods).set({ isActive: false });
    await expect(createConsoleOrder(fx.input, LEGACY_ADMIN)).rejects.toMatchObject({ code: expect.stringMatching(/VALIDATION|LOT_UNAVAILABLE/) });
    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(stockReservations)).toHaveLength(0);
    const [lot] = await db.select().from(lots).where(eq(lots.id, fx.lot.id));
    expect(lot!.quantityReservedG).toBe(0);
  });

  it("checks aggregate grams across different pack sizes on one lot", async () => {
    const fx = await fixture();
    await db.update(lots).set({ quantityOnHandG: 2200 }).where(eq(lots.id, fx.lot.id));
    await expect(createConsoleOrder(fx.input, LEGACY_ADMIN)).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(stockReservations)).toHaveLength(0);
  });

  it("rolls back order, lines and reserved counters if auditing fails", async () => {
    const fx = await fixture();
    await expect(createConsoleOrder(fx.input, { id: randomUUID(), name: "مدیر ناموجود", role: "admin" })).rejects.toThrow();
    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(orderLines)).toHaveLength(0);
    expect(await db.select().from(stockReservations)).toHaveLength(0);
    const [lot] = await db.select().from(lots).where(eq(lots.id, fx.lot.id));
    expect(lot!.quantityReservedG).toBe(0);
  });

  it("rejects manual payments with the wrong amount, a synthetic gateway provider or an expired stock hold", async () => {
    const fx = await fixture();
    const order = await createConsoleOrder(fx.input, LEGACY_ADMIN);
    const proof = { orderId: order.id, provider: "card_to_card", amountRial: order.totalRial, refId: "MANUAL-BANK-REF" };
    await expect(createConsolePayment({ ...proof, amountRial: 1 }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createConsolePayment({ ...proof, provider: "digipay" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    await db.update(stockReservations).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(stockReservations.orderId, order.id));
    await expect(createConsolePayment(proof, LEGACY_ADMIN)).rejects.toMatchObject({ code: "RESERVATION_EXPIRED" });
    expect(await db.select().from(payments)).toHaveLength(0);
  });

  it("requires a supported shipping route instead of creating an incomplete pickup order", async () => {
    const fx = await fixture();
    await db.insert(shippingMethods).values({ code: "in_person", titleFa: "حضوری", subtitleFa: "شرح", badgeFa: "حضوری", estimatedDays: "۲ روز" });
    await expect(createConsoleOrder({ ...fx.input, shippingMethod: "in_person" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createConsoleOrder({ ...fx.input, shipProvince: "فاقد پوشش" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.select().from(orders)).toHaveLength(0);
  });
});
