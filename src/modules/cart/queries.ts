/**
 * Cart persistence and live pricing.
 *
 * A cart line stores only (variety, pack size, quantity) — see cart.ts for
 * why. Every read here re-resolves the current price and availability
 * against today's sellable lots, using the exact same FEFO ordering
 * (`allocateCartForCheckout`) that checkout will use, so what the cart shows is
 * what checkout is actually about to charge, not an approximation of it.
 */
import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { cartItems, carts, lots, skus, varieties, type Cart } from "../../db/schema/index";
import { addRial, rial } from "../../globals/money";
import { DomainError } from "../../globals/errors";
import { grams, type Grams } from "../../globals/weight";
import { allocateCartForCheckout } from "../checkout/allocation";
import { clampQuantity, type ResolvedCartLine } from "./cart";

const isSellableLot = and(eq(lots.status, "active"), isNull(lots.deletedAt), gt(sql`${lots.quantityOnHandG} - ${lots.quantityReservedG}`, 0));

export async function getOrCreateCartByToken(token: string | undefined): Promise<Cart> {
  if (token) {
    const [existing] = await db.select().from(carts).where(eq(carts.cartToken, token));
    if (existing) return existing;
  }
  const [created] = await db
    .insert(carts)
    .values({ cartToken: token ?? randomUUID() })
    .returning();
  if (!created) throw new Error("failed to create cart");
  return created;
}

export async function attachCustomerToCart(cartId: string, customerId: string): Promise<void> {
  await db.update(carts).set({ customerId, updatedAt: new Date() }).where(eq(carts.id, cartId));
}

export async function addOrIncrementCartItem(
  cartId: string,
  varietyId: string,
  packSizeG: Grams,
  quantity: number,
): Promise<void> {
  const qty = clampQuantity(quantity);
  await db
    .insert(cartItems)
    .values({ cartId, varietyId, packSizeG, quantity: qty })
    .onConflictDoUpdate({
      target: [cartItems.cartId, cartItems.varietyId, cartItems.packSizeG],
      set: { quantity: sql`least(99, ${cartItems.quantity} + ${qty})`, updatedAt: new Date() },
    });
}

export async function setCartItemQuantity(itemId: string, quantity: number): Promise<void> {
  await db
    .update(cartItems)
    .set({ quantity: clampQuantity(quantity), updatedAt: new Date() })
    .where(eq(cartItems.id, itemId));
}

export async function removeCartItem(itemId: string): Promise<void> {
  await db.delete(cartItems).where(eq(cartItems.id, itemId));
}

export async function clearCart(cartId: string): Promise<void> {
  await db.delete(cartItems).where(eq(cartItems.cartId, cartId));
}

export interface RawCartItem {
  id: string;
  varietyId: string;
  packSizeG: Grams;
  quantity: number;
}

export async function listCartItems(cartId: string): Promise<RawCartItem[]> {
  const rows = await db.select().from(cartItems).where(eq(cartItems.cartId, cartId));
  return rows.map((r) => ({
    id: r.id,
    varietyId: r.varietyId,
    packSizeG: grams(r.packSizeG),
    quantity: r.quantity,
  }));
}

/**
 * Resolve raw cart rows into priced, availability-checked lines. Also
 * returns the `itemId` so the cart page can wire quantity controls without a
 * second round trip.
 */
export async function resolveCartLines(
  items: readonly RawCartItem[],
): Promise<(ResolvedCartLine & { itemId: string })[]> {
  if (items.length === 0) return [];

  const varietyIds = [...new Set(items.map((i) => i.varietyId))];
  const [varietyRows, lotRows] = await Promise.all([
    db.select().from(varieties).where(and(inArray(varieties.id, varietyIds), eq(varieties.isPublished, true), isNull(varieties.deletedAt))),
    db.select().from(lots).where(and(inArray(lots.varietyId, varietyIds), isSellableLot)),
  ]);
  const skuRows = lotRows.length
    ? await db
        .select()
        .from(skus)
        .where(and(eq(skus.isActive, true), isNull(skus.deletedAt), inArray(skus.lotId, lotRows.map((l) => l.id))))
    : [];

  const varietyById = new Map(varietyRows.map((v) => [v.id, v]));

  // Checkout allocates in stable item-ID order. Carry each successful line's
  // grams forward so different pack sizes cannot promise the same stock.
  const allocatedGByLot = new Map<string, number>();
  const resolvedByItemId = new Map<string, ResolvedCartLine & { itemId: string }>();
  for (const item of [...items].sort((a, b) => a.id.localeCompare(b.id))) {
    const variety = varietyById.get(item.varietyId);
    let quote: ReturnType<typeof allocateCartForCheckout> | undefined;
    if (variety) {
      try {
        quote = allocateCartForCheckout([item], lotRows.map((lot) => ({
          ...lot,
          quantityOnHandG: lot.quantityOnHandG - (allocatedGByLot.get(lot.id) ?? 0),
        })), skuRows);
      } catch (error) {
        if (!(error instanceof DomainError) || !["OUT_OF_STOCK", "LOT_UNAVAILABLE", "VALIDATION"].includes(error.code)) throw error;
      }
    }
    if (quote) {
      for (const allocation of quote.reservationRows) {
        allocatedGByLot.set(allocation.lotId, (allocatedGByLot.get(allocation.lotId) ?? 0) + allocation.quantityG);
      }
    }
    // A line may span differently priced lots. Keep the first allocated
    // pack's actual unit price as a reference; never multiply it to infer
    // the line total. The cart renders the exact sum of the allocated packs.
    const unitPriceRial = rial(quote?.orderLineRows[0]?.unitPriceRial ?? 0);
    const lineTotalRial = quote ? addRial(...quote.orderLineRows.map((line) => rial(line.lineTotalRial)), rial(0)) : rial(0);
    resolvedByItemId.set(item.id, {
      itemId: item.id,
      varietyId: item.varietyId,
      varietySlug: variety?.slug ?? "",
      varietyNameFa: variety?.nameFa ?? "؟",
      packSizeG: item.packSizeG,
      quantity: item.quantity,
      unitPriceRial,
      lineTotalRial,
      lineWeightG: grams(item.packSizeG * item.quantity),
      isAvailable: quote !== undefined,
    });
  }
  // Preserve display order while allocating independently of query order.
  return items.map((item) => resolvedByItemId.get(item.id)!);
}
