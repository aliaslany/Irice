import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type Database } from "../../db/client";
import { carts, cartItems, customers, lots, skus, varieties, pickupLocations, pickupLocationInventory, shippingMethods, stockReservations, orders } from "../../db/schema/index";
import { DomainError } from "../../globals/errors";
import { maxRedeemablePoints, redemptionValueRial } from "../loyalty/points";
import { allocateCartForCheckout } from "./allocation";

export interface CheckoutItemsPreview {
  subtotalRial: number;
  totalWeightG: number;
  maxPoints: number;
  maxDiscountRial: number;
  lines: Array<{ varietyNameFa: string; lotCode: string; packSizeG: number; packs: number; unitPriceRial: number; lineTotalRial: number }>;
}

/** An advisory read. Order creation repeats this allocation under locks and checks the displayed totals. */
export async function previewCheckoutItems(
  cartId: string, customerId: string, pickupLocationId?: string,
  reader: Pick<Database, "select"> = db,
): Promise<CheckoutItemsPreview> {
  const [cart] = await reader.select().from(carts).where(eq(carts.id, cartId));
  if (!cart || (cart.customerId !== null && cart.customerId !== customerId)) throw new DomainError("FORBIDDEN");
  const [customer] = await reader.select().from(customers).where(eq(customers.id, customerId));
  if (!customer) throw new DomainError("FORBIDDEN");
  if (pickupLocationId) {
    const [location] = await reader.select({ id: pickupLocations.id }).from(pickupLocations)
      .where(and(eq(pickupLocations.id, pickupLocationId), eq(pickupLocations.isActive, true), isNull(pickupLocations.deletedAt)));
    const [method] = await reader.select({ id: shippingMethods.id }).from(shippingMethods)
      .where(and(eq(shippingMethods.code, "in_person"), eq(shippingMethods.isActive, true), isNull(shippingMethods.deletedAt)));
    if (!location || !method) throw new DomainError("LOT_UNAVAILABLE");
  }
  const items = await reader.select().from(cartItems).where(eq(cartItems.cartId, cartId));
  if (!items.length) throw new DomainError("VALIDATION");
  const varietyIds = [...new Set(items.map((item) => item.varietyId))];
  const varietyRows = await reader.select().from(varieties)
    .where(and(inArray(varieties.id, varietyIds), eq(varieties.isPublished, true), isNull(varieties.deletedAt)));
  if (varietyRows.length !== varietyIds.length) throw new DomainError("LOT_UNAVAILABLE");
  const lotRows = await reader.select().from(lots)
    .where(and(inArray(lots.varietyId, varietyIds), eq(lots.status, "active"), isNull(lots.deletedAt)));
  const lotIds = lotRows.map((lot) => lot.id);
  const skuRows = lotIds.length ? await reader.select().from(skus)
    .where(and(inArray(skus.lotId, lotIds), eq(skus.isActive, true), isNull(skus.deletedAt))) : [];
  const centerRows = pickupLocationId && lotIds.length ? await reader.select().from(pickupLocationInventory)
    .where(and(eq(pickupLocationInventory.pickupLocationId, pickupLocationId), inArray(pickupLocationInventory.lotId, lotIds))) : [];
  const heldRows = pickupLocationId && lotIds.length ? await reader.select({ lotId: stockReservations.lotId, quantityG: sql<string>`sum(${stockReservations.quantityG})` })
    .from(stockReservations).innerJoin(orders, eq(orders.id, stockReservations.orderId))
    .where(and(eq(stockReservations.status, "active"), inArray(stockReservations.lotId, lotIds),
      eq(orders.deliveryMethod, "pickup"), eq(orders.pickupLocationId, pickupLocationId),
      inArray(orders.status, ["pending_payment", "payment_failed"])))
    .groupBy(stockReservations.lotId) : [];
  const allocated = allocateCartForCheckout(items, lotRows, skuRows, pickupLocationId ? {
    onHandByLot: new Map(centerRows.map((row) => [row.lotId, row.quantityOnHandG])),
    heldByLot: new Map(heldRows.map((row) => [row.lotId, Number(row.quantityG)])),
  } : undefined);
  const maxPoints = maxRedeemablePoints(allocated.subtotalRial, customer.pointsBalanceCache);
  return { subtotalRial: allocated.subtotalRial, totalWeightG: allocated.totalWeightG,
    maxPoints, maxDiscountRial: redemptionValueRial(maxPoints),
    lines: allocated.orderLineRows.map((line) => ({
      varietyNameFa: varietyRows.find((variety) => variety.id === line.varietyId)!.nameFa,
      lotCode: lotRows.find((lot) => lot.id === line.lotId)!.code,
      packSizeG: line.packSizeG, packs: line.packs, unitPriceRial: line.unitPriceRial, lineTotalRial: line.lineTotalRial,
    })),
  };
}
