import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../../db/client";
import { customers, lots, orderLines, orders, shippingMethods, shippingZones, skus, stockReservations, varieties } from "../../db/schema/index";
import { loadEnv } from "../../globals/config";
import { DomainError } from "../../globals/errors";
import { addRial, rial } from "../../globals/money";
import { grams } from "../../globals/weight";
import { CARD_TO_CARD_HOLD_HOURS, expireStaleHolds } from "../checkout/checkout";
import { createReservation } from "../inventory/reservations";
import { generateOrderNumber } from "../orders/order-number";
import { calculateDynamicShippingQuote, matchZoneForProvince } from "../shipping/queries";
import type { AdminIdentity } from "./access";
import { recordAdminAudit } from "./audit";
import type { CreateConsoleOrderInput } from "./console-validation";

/** Back-office phone orders select actual packs; money and stock use their persisted snapshots. */
export async function createManualOrder(value: CreateConsoleOrderInput, actor: AdminIdentity) {
  return db.transaction(async (tx) => {
    await expireStaleHolds(tx);
    const skuIds = value.items.map((item) => item.skuId);
    const candidates = await tx.select({ lotId: skus.lotId }).from(skus).where(inArray(skus.id, skuIds));
    const lotIds = [...new Set(candidates.map((item) => item.lotId))];
    if (lotIds.length === 0) throw new DomainError("LOT_UNAVAILABLE");
    // Same order as storefront checkout/settlement: global lots, SKUs, customer.
    const lockedLots = await tx.select().from(lots).where(inArray(lots.id, lotIds)).orderBy(lots.id).for("update");
    const selectedSkus = await tx.select().from(skus).where(inArray(skus.id, skuIds)).orderBy(skus.id).for("share");
    const published = await tx.select({ id: varieties.id }).from(varieties).where(and(
      inArray(varieties.id, [...new Set(lockedLots.map((lot) => lot.varietyId))]),
      eq(varieties.isPublished, true), isNull(varieties.deletedAt),
    ));
    const publishedIds = new Set(published.map((row) => row.id));
    const [customer] = await tx.select({ id: customers.id }).from(customers)
      .where(and(eq(customers.id, value.customerId), isNull(customers.deletedAt))).for("update");
    if (!customer) throw new DomainError("VALIDATION", "selected customer is unavailable");

    const heldByLot = new Map<string, number>();
    const lines = value.items.map((item) => {
      const sku = selectedSkus.find((row) => row.id === item.skuId);
      const lot = lockedLots.find((row) => row.id === sku?.lotId);
      if (!sku || !sku.isActive || sku.deletedAt || !lot || lot.status !== "active" || lot.deletedAt || !publishedIds.has(lot.varietyId)) {
        throw new DomainError("LOT_UNAVAILABLE");
      }
      const lineWeightG = sku.packSizeG * item.packs;
      const lineTotalRial = sku.priceRial * item.packs;
      if (!Number.isSafeInteger(lineWeightG) || lineWeightG <= 0 || !Number.isSafeInteger(lineTotalRial) || lineTotalRial <= 0) {
        throw new DomainError("VALIDATION", "manual order exceeds supported weight or price");
      }
      const totalHeld = (heldByLot.get(lot.id) ?? 0) + lineWeightG;
      if (totalHeld > lot.quantityOnHandG - lot.quantityReservedG) throw new DomainError("OUT_OF_STOCK");
      heldByLot.set(lot.id, totalHeld);
      return { varietyId: lot.varietyId, lotId: lot.id, skuId: sku.id, packSizeG: sku.packSizeG,
        packs: item.packs, unitPriceRial: sku.priceRial, lineTotalRial, lineWeightG };
    });
    const rawSubtotal = lines.reduce((sum, line) => sum + line.lineTotalRial, 0);
    const totalWeightG = lines.reduce((sum, line) => sum + line.lineWeightG, 0);
    if (!Number.isSafeInteger(rawSubtotal) || !Number.isSafeInteger(totalWeightG)) throw new DomainError("VALIDATION");
    const subtotalRial = rial(rawSubtotal);
    const [method] = await tx.select().from(shippingMethods).where(and(
      eq(shippingMethods.code, value.shippingMethod), eq(shippingMethods.isActive, true), isNull(shippingMethods.deletedAt),
    ));
    if (!method || method.code === "in_person") throw new DomainError("VALIDATION", "manual shipping method is unavailable");
    const zones = await tx.select().from(shippingZones).where(and(eq(shippingZones.isActive, true), isNull(shippingZones.deletedAt))).orderBy(shippingZones.sortOrder);
    const zone = matchZoneForProvince(value.shipProvince, zones);
    const shippingFeeRial = calculateDynamicShippingQuote({ totalWeightG: grams(totalWeightG), subtotalRial, zone, method,
      globalFreeShippingThresholdRial: rial(loadEnv().FREE_SHIPPING_THRESHOLD_RIAL) }).feeRial;
    const totalRial = addRial(subtotalRial, shippingFeeRial);
    const [order] = await tx.insert(orders).values({
      orderNumber: value.orderNumber?.trim() || generateOrderNumber(), customerId: customer.id,
      shipRecipientName: value.shipRecipientName, shipRecipientMobile: value.shipRecipientMobile,
      shipProvince: value.shipProvince, shipCity: value.shipCity, shipLine1: value.shipLine1,
      shipPostalCode: value.shipPostalCode || null, deliveryMethod: "shipping", shippingMethod: method.code,
      paymentMethod: "card_to_card", status: "pending_payment", subtotalRial, shippingFeeRial,
      discountRial: 0, totalRial, totalWeightG,
    }).returning();
    if (!order) throw new Error("Manual order creation failed");
    await tx.insert(orderLines).values(lines.map((line) => ({ ...line, orderId: order.id })));
    for (const [lotId, quantityG] of heldByLot) {
      await createReservation(tx, { lotId, quantityG: grams(quantityG), orderId: order.id, idempotencyKey: `manual:${order.id}:${lotId}` });
    }
    await tx.update(stockReservations).set({ expiresAt: new Date(Date.now() + CARD_TO_CARD_HOLD_HOURS * 60 * 60 * 1000) })
      .where(eq(stockReservations.orderId, order.id));
    await recordAdminAudit(tx, actor, "orders", "create", order.id, {
      orderNumber: order.orderNumber, totalRial: order.totalRial, itemCount: lines.length, source: "manual",
    });
    return order;
  });
}
