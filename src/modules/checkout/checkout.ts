/**
 * Checkout: reserve → order → pay → verify.
 *
 * `placeOrder` is deliberately split across two transactions with the
 * payment-gateway HTTP call sitting between them, never inside either one:
 * a database transaction should never hold row locks open across a network
 * round trip to an external service. Transaction 1 does all the inventory
 * and money work and commits with the order in `pending_payment`;
 * transaction 2 (a single small update) attaches the gateway's authority
 * once we have it. A failed initiation leaves a failed attempt and a saved,
 * retryable order. Expired unpaid holds are reclaimed by the scheduled sweep.
 *
 * `verifyPayment` is the idempotent half: ZarinPal (and our fake gateway)
 * can and will redeliver the callback, so the whole function must be safe to
 * run twice for the same authority. The payment row's own status is checked
 * under a row lock before any stock or points move, which is what makes a
 * replay a no-op instead of a double-sale.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type Transaction } from "../../db/client";
import {
  addresses,
  bankAccounts,
  carts,
  cartItems,
  customers,
  lots,
  orders,
  orderLines,
  payments,
  skus,
  coupons,
  pickupLocations,
  pickupLocationInventory,
  stockReservations,
  varieties,
} from "../../db/schema/index";
import { loadEnv } from "../../globals/config";
import { DomainError } from "../../globals/errors";
import { addRial, rial } from "../../globals/money";
import { grams } from "../../globals/weight";
import { allocateCartForCheckout } from "./allocation";
import {
  consumeReservationsForOrder,
  createReservation,
  releaseReservationsForOrder,
  sweepExpiredReservations,
} from "../inventory/reservations";
import { applyPurchaseRewards, redeemPointsAtCheckout, refundPointsForOrder, type RewardResult } from "../loyalty/apply";
import { applyRedemption } from "../loyalty/points";
import { canHandle, holdsReservation, nextOrderStatus, type OrderStatus } from "../orders/lifecycle";
import type { StoreSettings } from "../../db/schema/settings";
import { generateOrderNumber } from "../orders/order-number";
import { getPaymentProvider, resolvePaymentProvider } from "../payments";
import { DigipayError } from "../payments/digipay";
import type { PaymentProvider } from "../payments/provider";
import { getActiveBankAccount, type PublicBankAccount } from "../payments/bank-accounts";
import { getStoreSettings } from "../settings/store-settings";
import {
  getActiveShippingMethods,
  getActiveShippingZones,
  matchZoneForProvince,
  calculateDynamicShippingQuote,
} from "../shipping/queries";
import {
  notifyOrderPlaced,
  notifyOrderPaid,
  notifyOrderCancelled,
} from "../identity/sms";

/**
 * Release any hold whose lease has passed, cancelling orders that never paid
 * and refunding any points they'd redeemed. Called at the top of every
 * checkout and the scheduled expiry job so abandoned holds become available
 * even when another customer has not visited checkout yet.
 */
export async function expireStaleHolds(tx: Transaction): Promise<void> {
  const affectedOrderIds = await sweepExpiredReservations(tx);
  for (const orderId of affectedOrderIds) {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!order) continue;
    if (holdsReservation(order.status as OrderStatus) && canHandle(order.status as OrderStatus, "expire")) {
      await tx
        .update(orders)
        .set({ status: nextOrderStatus(order.status as OrderStatus, "expire") })
        .where(eq(orders.id, orderId));
      await refundPointsForOrder(tx, orderId);
    }
  }
}

/** Center holds are the same stock reservations as global holds, never a second counter. */
async function pickupReservedByLot(tx: Transaction, pickupLocationId: string, lotIds: string[]) {
  if (lotIds.length === 0) return new Map<string, number>();
  const rows = await tx.select({
    lotId: stockReservations.lotId,
    heldG: sql<string>`sum(${stockReservations.quantityG})`,
  }).from(stockReservations)
    .innerJoin(orders, eq(orders.id, stockReservations.orderId))
    .where(and(
      eq(stockReservations.status, "active"),
      inArray(stockReservations.lotId, lotIds),
      eq(orders.deliveryMethod, "pickup"),
      eq(orders.pickupLocationId, pickupLocationId),
      inArray(orders.status, ["pending_payment", "payment_failed"]),
    )).groupBy(stockReservations.lotId);
  return new Map(rows.map((row) => [row.lotId, Number(row.heldG)]));
}

export interface PlaceOrderInput {
  cartId: string;
  customerId: string;
  addressId: string;
  shippingMethod?: string | undefined;
  /** Requested redemption; silently clamped to what's actually allowed. */
  pointsToRedeem: number;
  deliveryMethod?: "shipping" | "pickup" | undefined;
  pickupLocationId?: string | undefined;
  couponCode?: string | undefined;
  paymentMethod?: "online" | "digipay" | "card_to_card" | undefined;
  receiptTrackingCode?: string | undefined;
  receiptImageUrl?: string | undefined;
  receiptNote?: string | undefined;
  cardLastFour?: string | undefined;
  bankAccountId?: string | undefined;
  bankAccountUpdatedAt?: string | undefined;
  /** Values last shown to the buyer; rechecked against the locked allocation. */
  expectedSubtotalRial?: number | undefined;
  expectedTotalRial?: number | undefined;
  siteUrl: string;
}

export interface PlaceOrderResult {
  orderId: string;
  orderNumber: string;
  redirectUrl: string;
}

/** Manual bank receipts fallback hold duration when store_settings is unavailable. */
export const CARD_TO_CARD_HOLD_HOURS = 24;

export function effectiveCardToCardHoldHours(settings?: Pick<StoreSettings, "cardToCardReservationHours">): number {
  const configured = settings?.cardToCardReservationHours;
  return typeof configured === "number" && Number.isSafeInteger(configured) && configured >= 1 && configured <= 168
    ? configured
    : CARD_TO_CARD_HOLD_HOURS;
}

/** Persist the attempt before contacting a gateway, so every return can be correlated. */
async function startGatewayAttempt(order: { id: string; orderNumber: string; totalRial: number; mobile: string }, provider: PaymentProvider, siteUrl: string): Promise<string> {
  const attemptId = randomUUID();
  const initialAuthority = provider.name === "digipay" ? `dp_${attemptId}` : `pending_${attemptId}`;
  await db.insert(payments).values({ id: attemptId, orderId: order.id, provider: provider.name,
    authority: initialAuthority, status: "pending", amountRial: order.totalRial });
  try {
    const requested = await provider.requestPayment({
      amountRial: rial(order.totalRial), description: `سفارش از دست ${order.orderNumber}`,
      callbackUrl: `${siteUrl}/pay/callback?gateway=${provider.name}&orderId=${order.id}`,
      mobile: order.mobile, orderNumber: order.orderNumber, orderId: order.id, paymentAttemptId: attemptId,
    });
    await db.update(payments).set({ authority: requested.authority }).where(eq(payments.id, attemptId));
    return requested.redirectUrl;
  } catch (error) {
    const reason = error instanceof DigipayError ? `${error.stage}:${error.reason}` : "unavailable";
    await db.transaction(async (tx) => {
      const [payment] = await tx.select().from(payments).where(eq(payments.id, attemptId)).for("update");
      if (!payment || payment.status !== "pending") return;
      const [current] = await tx.select().from(orders).where(eq(orders.id, order.id)).for("update");
      await tx.update(payments).set({ status: "failed", failureReason: `gateway_request_failed:${provider.name}:${reason}` })
        .where(eq(payments.id, attemptId));
      if (current && canHandle(current.status as OrderStatus, "pay_fail")) {
        await tx.update(orders).set({ status: nextOrderStatus(current.status as OrderStatus, "pay_fail"), updatedAt: new Date() })
          .where(eq(orders.id, order.id));
      }
    });
    // The saved order and its stock hold are visible and retryable. Do not
    // leave a buyer on an emptied checkout with only a generic error toast.
    return `/orders/${order.id}?payment=start_failed`;
  }
}

function dispatchOrderPlacedTelegram(
  storeConfig: StoreSettings,
  params: {
    orderNumber: string;
    customerName: string;
    mobile: string;
    totalToman: number;
    paymentMethod: "online" | "digipay" | "card_to_card";
    shippingMethodFa: string;
    receiptTrackingCode?: string | undefined;
    cardLastFour?: string | undefined;
    receiptNote?: string | undefined;
  },
): void {
  const sendNewOrder = storeConfig.telegramNotifyEnabled && storeConfig.telegramNotifyOnNewOrder;
  const sendReceipt =
    storeConfig.telegramNotifyEnabled &&
    storeConfig.telegramNotifyOnReceiptUploaded &&
    params.paymentMethod === "card_to_card" &&
    Boolean(params.receiptTrackingCode);
  if (!sendNewOrder && !sendReceipt) return;

  void (async () => {
    const { notifyOrderPlacedTelegram, notifyReceiptUploadedTelegram } = await import("../notifications/telegram");
    const methodFa = params.paymentMethod === "card_to_card"
      ? "کارت‌به‌کارت و واریز بانکی"
      : params.paymentMethod === "digipay"
      ? "خرید اقساطی/اعتباری دیجی‌پی"
      : "پرداخت آنلاین شاپرک";

    if (sendNewOrder) {
      await notifyOrderPlacedTelegram({
        orderNumber: params.orderNumber,
        customerName: params.customerName,
        mobile: params.mobile,
        totalToman: params.totalToman,
        paymentMethod: methodFa,
        shippingMethod: params.shippingMethodFa,
      });
    }

    if (sendReceipt && params.receiptTrackingCode) {
      await notifyReceiptUploadedTelegram({
        orderNumber: params.orderNumber,
        customerName: params.customerName,
        trackingCode: params.receiptTrackingCode,
        cardLastFour: params.cardLastFour,
        totalToman: params.totalToman,
        receiptNote: params.receiptNote,
      });
    }
  })().catch((tgErr) => {
    // eslint-disable-next-line no-console
    console.warn("Failed to send order placed telegram notification:", tgErr);
  });
}

function dispatchOrderPaidTelegram(
  storeConfig: StoreSettings,
  data: { orderNumber: string; customerName: string; refId: string; totalToman: number },
): void {
  if (!storeConfig.telegramNotifyEnabled || !storeConfig.telegramNotifyOnPaid) return;
  void (async () => {
    const { notifyOrderPaidTelegram } = await import("../notifications/telegram");
    await notifyOrderPaidTelegram(data);
  })().catch((tgErr) => {
    // eslint-disable-next-line no-console
    console.warn("Failed to send order paid telegram notification:", tgErr);
  });
}

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const env = loadEnv();
  if (input.deliveryMethod !== undefined && !["shipping", "pickup"].includes(input.deliveryMethod)) {
    throw new DomainError("VALIDATION", "unsupported delivery mode");
  }
  if (input.paymentMethod !== undefined && !["online", "digipay", "card_to_card"].includes(input.paymentMethod)) {
    throw new DomainError("VALIDATION", "unsupported payment method");
  }
  if (!Number.isSafeInteger(input.pointsToRedeem) || input.pointsToRedeem < 0) {
    throw new DomainError("VALIDATION", "invalid redemption amount");
  }
  for (const amount of [input.expectedSubtotalRial, input.expectedTotalRial]) {
    if (amount !== undefined && (!Number.isSafeInteger(amount) || amount < 0)) {
      throw new DomainError("VALIDATION", "invalid checkout quote amount");
    }
  }
  const isPickup = input.deliveryMethod === "pickup";
  const storeConfig = await getStoreSettings();
  const cardToCardHoldHours = effectiveCardToCardHoldHours(storeConfig);
  // Fail missing merchant configuration before changing the cart or taking stock.
  const onlineProvider = input.paymentMethod === "card_to_card" ? null
    : getPaymentProvider(input.paymentMethod === "digipay" ? "digipay" : "online", input.siteUrl, storeConfig);

  const created = await db.transaction(async (tx) => {
    await expireStaleHolds(tx);
    let bankAccount: PublicBankAccount | null = null;
    if (input.paymentMethod === "card_to_card") {
      await tx.select({ id: bankAccounts.id }).from(bankAccounts)
        .where(and(eq(bankAccounts.isActive, true), isNull(bankAccounts.deletedAt))).orderBy(bankAccounts.id).for("share");
      bankAccount = await getActiveBankAccount(tx);
      if (!bankAccount || !input.bankAccountId || !input.bankAccountUpdatedAt
        || input.bankAccountId !== bankAccount.id || input.bankAccountUpdatedAt !== bankAccount.updatedAt) {
        throw new DomainError("BANK_ACCOUNT_CHANGED");
      }
      if (!input.receiptTrackingCode?.trim()) throw new DomainError("VALIDATION", "bank receipt tracking code is required");
    }

    const [cart] = await tx.select().from(carts).where(eq(carts.id, input.cartId)).for("update");
    if (!cart || (cart.customerId !== null && cart.customerId !== input.customerId)) {
      throw new DomainError("NOT_FOUND", "cart does not belong to this customer");
    }
    // Anonymous carts are bound to the authenticated customer only after the
    // Server Action has checked the cart cookie against the submitted ID.
    if (cart.customerId === null) await tx.update(carts).set({ customerId: input.customerId }).where(eq(carts.id, cart.id));

    const [address] = await tx
      .select()
      .from(addresses)
      .where(and(eq(addresses.id, input.addressId), eq(addresses.customerId, input.customerId)));
    if (!address) {
      throw new DomainError("VALIDATION", "address does not belong to this customer", {
        addressId: input.addressId,
      });
    }
    if (isPickup) {
      if (!input.pickupLocationId) throw new DomainError("VALIDATION", "pickup center is required");
      const [location] = await tx.select({ id: pickupLocations.id }).from(pickupLocations)
        .where(and(eq(pickupLocations.id, input.pickupLocationId), eq(pickupLocations.isActive, true), isNull(pickupLocations.deletedAt)));
      if (!location) throw new DomainError("VALIDATION", "pickup center is unavailable");
    }

    const items = await tx.select().from(cartItems).where(eq(cartItems.cartId, input.cartId));
    if (items.length === 0) {
      throw new DomainError("VALIDATION", "cart is empty");
    }

    // Lock every candidate lot for every variety in the cart up front, in a
    // single statement — locking one variety's lots at a time in a loop
    // would let two concurrent checkouts across different varieties lock in
    // opposite orders and deadlock each other.
    const varietyIds = [...new Set(items.map((i) => i.varietyId))];
    const publishedVarieties = await tx.select({ id: varieties.id }).from(varieties)
      .where(and(inArray(varieties.id, varietyIds), eq(varieties.isPublished, true), isNull(varieties.deletedAt)));
    if (publishedVarieties.length !== varietyIds.length) {
      throw new DomainError("LOT_UNAVAILABLE", "a cart product is no longer published");
    }
    const lockedLots = await tx
      .select()
      .from(lots)
      .where(and(inArray(lots.varietyId, varietyIds), eq(lots.status, "active"), isNull(lots.deletedAt)))
      .orderBy(lots.id) // fixed lock order, belt-and-suspenders against deadlock
      .for("update");

    const lotIds = lockedLots.map((l) => l.id);
    // All checkout and settlement paths lock global lots first, then center
    // rows in lot order. A simultaneous shopper must see the committed hold.
    const centerRows = isPickup && input.pickupLocationId && lotIds.length > 0
      ? await tx.select().from(pickupLocationInventory)
        .where(and(eq(pickupLocationInventory.pickupLocationId, input.pickupLocationId), inArray(pickupLocationInventory.lotId, lotIds)))
        .orderBy(pickupLocationInventory.lotId).for("update")
      : [];
    const centerOnHandByLot = new Map(centerRows.map((row) => [row.lotId, row.quantityOnHandG]));
    const centerHeldByLot = isPickup && input.pickupLocationId
      ? await pickupReservedByLot(tx, input.pickupLocationId, lotIds)
      : new Map<string, number>();
    const skuRows = lotIds.length
      ? await tx.select().from(skus).where(and(eq(skus.isActive, true), isNull(skus.deletedAt), inArray(skus.lotId, lotIds)))
      : [];

    const { orderLineRows, reservationRows, subtotalRial, totalWeightG } = allocateCartForCheckout(
      items, lockedLots, skuRows,
      isPickup ? { onHandByLot: centerOnHandByLot, heldByLot: centerHeldByLot } : undefined,
    );
    if (input.expectedSubtotalRial !== undefined && input.expectedSubtotalRial !== subtotalRial) {
      throw new DomainError("CHECKOUT_QUOTE_CHANGED");
    }
    const [activeMethods, activeZones] = await Promise.all([
      getActiveShippingMethods(),
      getActiveShippingZones(),
    ]);
    const methodCode = isPickup ? "in_person" : (input.shippingMethod ?? "post");
    const chosenMethod = activeMethods.find((m) => m.code === methodCode);
    if (!chosenMethod || (!isPickup && chosenMethod.code === "in_person")) {
      throw new DomainError("VALIDATION", "selected delivery method is unavailable");
    }
    let shippingFeeRial = 0;
    if (!isPickup) {
      const zone = matchZoneForProvince(address.province, activeZones);
      shippingFeeRial = calculateDynamicShippingQuote({
        totalWeightG: grams(totalWeightG), zone, method: chosenMethod, subtotalRial,
        globalFreeShippingThresholdRial: rial(env.FREE_SHIPPING_THRESHOLD_RIAL),
      }).feeRial;
    }

    const [customer] = await tx
      .select()
      .from(customers)
      .where(eq(customers.id, input.customerId))
      .for("update");
    if (!customer) throw new DomainError("VALIDATION", "customer not found", { customerId: input.customerId });

    const redemption = applyRedemption(subtotalRial, customer.pointsBalanceCache, input.pointsToRedeem);

    let couponDiscountRial = 0;
    let couponId: string | null = null;
    let validatedCouponCode: string | null = null;

    if (input.couponCode) {
      const cleanCode = input.couponCode.trim().toUpperCase();
      const [foundCoupon] = await tx
        .select()
        .from(coupons)
        .where(and(eq(coupons.code, cleanCode), eq(coupons.isActive, true), isNull(coupons.deletedAt)))
        .for("update");

      if (foundCoupon) {
        const now = new Date();
        const expired = foundCoupon.expiresAt && foundCoupon.expiresAt < now;
        // A pending order reserves a coupon use, but only successful payment
        // counts as redemption. The coupon row lock serializes reservations.
        const [pending] = await tx.select({ count: sql<number>`count(*)::int` }).from(orders)
          .where(and(eq(orders.couponId, foundCoupon.id), inArray(orders.status, ["pending_payment", "payment_failed"]), isNull(orders.deletedAt)));
        const limitReached = foundCoupon.usageLimit !== null && foundCoupon.usageLimit !== undefined
          && foundCoupon.usageCount + Number(pending?.count ?? 0) >= foundCoupon.usageLimit;
        const minNotMet = subtotalRial < foundCoupon.minOrderToman * 10;

        if (!expired && !limitReached && !minNotMet) {
          couponId = foundCoupon.id;
          validatedCouponCode = foundCoupon.code;
          if (foundCoupon.discountType === "percentage") {
            couponDiscountRial = Math.floor(subtotalRial * (foundCoupon.discountValue / 100));
            if (foundCoupon.maxDiscountToman) {
              couponDiscountRial = Math.min(couponDiscountRial, foundCoupon.maxDiscountToman * 10);
            }
          } else {
            couponDiscountRial = Math.min(foundCoupon.discountValue * 10, subtotalRial);
          }
        } else {
          throw new DomainError("VALIDATION", "coupon is expired, exhausted or below minimum order");
        }
      } else {
        throw new DomainError("VALIDATION", "coupon is unavailable");
      }
    }

    const totalDiscountRial = Math.min(subtotalRial, redemption.discountRial + couponDiscountRial);
    const subtotalAfterDiscount = Math.max(0, subtotalRial - totalDiscountRial);
    const totalRial = addRial(rial(subtotalAfterDiscount), rial(shippingFeeRial));

    if (input.expectedTotalRial !== undefined && input.expectedTotalRial !== totalRial) {
      throw new DomainError("CHECKOUT_QUOTE_CHANGED");
    }

    const orderNumber = generateOrderNumber();
    const [order] = await tx
      .insert(orders)
      .values({
        orderNumber,
        customerId: input.customerId,
        addressId: address.id,
        shipRecipientName: address.recipientName,
        shipRecipientMobile: address.recipientMobile,
        shipProvince: address.province,
        shipCity: address.city,
        shipLine1: address.line1,
        shipPostalCode: address.postalCode,
        couponId,
        couponCode: validatedCouponCode,
        deliveryMethod: isPickup ? "pickup" : "shipping",
        pickupLocationId: isPickup ? (input.pickupLocationId ?? null) : null,
        paymentMethod: input.paymentMethod || "online",
        shippingMethod: isPickup ? "in_person" : (input.shippingMethod || "post"),
        status: "pending_payment",
        subtotalRial,
        shippingFeeRial,
        discountRial: totalDiscountRial,
        totalRial,
        totalWeightG,
        pointsRedeemed: redemption.pointsRedeemed,
      })
      .returning();
    if (!order) throw new Error("failed to create order");

    for (const line of orderLineRows) {
      await tx.insert(orderLines).values({ ...line, orderId: order.id });
    }

    // Idempotency keys are per (order, lot, pack size): the same lot can
    // legitimately be allocated to two different cart lines (two pack sizes
    // cut from one lot), and those must not collide on one reservation key.
    for (const [index, reservation] of reservationRows.entries()) {
      await createReservation(tx, {
        lotId: reservation.lotId,
        quantityG: reservation.quantityG,
        orderId: order.id,
        idempotencyKey: `reserve:${order.id}:${reservation.lotId}:${index}`,
      });
    }
    if (input.paymentMethod === "card_to_card") {
      await tx.update(stockReservations).set({ expiresAt: new Date(Date.now() + cardToCardHoldHours * 60 * 60 * 1000) })
        .where(eq(stockReservations.orderId, order.id));
    }

    if (redemption.pointsRedeemed > 0) {
      await redeemPointsAtCheckout(tx, {
        customerId: customer.id,
        orderId: order.id,
        points: redemption.pointsRedeemed,
      });
    }

    await tx.delete(cartItems).where(eq(cartItems.cartId, input.cartId));

    // Receipt and its destination snapshot belong to the order transaction:
    // a failed insert must leave the buyer's cart and stock untouched.
    if (input.paymentMethod === "card_to_card") {
      await tx.insert(payments).values({
        orderId: order.id, provider: "card_to_card", authority: `c2c_${randomUUID()}`,
        status: "pending", amountRial: totalRial,
        receiptTrackingCode: input.receiptTrackingCode?.trim() || null,
        receiptImageUrl: input.receiptImageUrl?.trim() || null,
        receiptNote: input.receiptNote?.trim() || null,
        cardLastFour: input.cardLastFour?.trim() || null,
        bankAccountSnapshot: bankAccount,
      });
    }

    return {
      orderId: order.id,
      orderNumber,
      totalRial,
      customerMobile: customer.mobile,
      recipientMobile: address.recipientMobile,
      recipientName: address.recipientName,
      bankAccount,
    };
  });

  // Trigger order placed SMS notification (non-blocking)
  await notifyOrderPlaced({
    mobile: created.recipientMobile || created.customerMobile,
    recipientName: created.recipientName,
    orderNumber: created.orderNumber,
    totalToman: Math.round(created.totalRial / 10),
    paymentMethod: input.paymentMethod || "online",
  });

  // Fire Telegram notification outside the checkout response path so slow/blocked Telegram API never stalls redirects.
  dispatchOrderPlacedTelegram(storeConfig, {
    orderNumber: created.orderNumber,
    customerName: created.recipientName,
    mobile: created.recipientMobile || created.customerMobile,
    totalToman: Math.round(created.totalRial / 10),
    paymentMethod: input.paymentMethod || "online",
    shippingMethodFa: input.deliveryMethod === "pickup" ? "تحویل حضوری" : (input.shippingMethod || "post"),
    receiptTrackingCode: input.receiptTrackingCode,
    cardLastFour: input.cardLastFour,
    receiptNote: input.receiptNote,
  });

  // If card_to_card offline payment, record receipt and redirect to order page directly
  const isCardToCard = input.paymentMethod === "card_to_card";
  if (isCardToCard) {
    return {
      orderId: created.orderId,
      orderNumber: created.orderNumber,
      redirectUrl: `/orders/${created.orderId}?offline=success`,
    };
  }

  if (!onlineProvider) throw new DomainError("PAYMENT_FAILED");
  const redirectUrl = await startGatewayAttempt({ id: created.orderId, orderNumber: created.orderNumber,
    totalRial: created.totalRial, mobile: created.customerMobile }, onlineProvider, input.siteUrl);
  return { orderId: created.orderId, orderNumber: created.orderNumber, redirectUrl };
}

export interface VerifyPaymentResult {
  orderId: string;
  orderNumber: string;
  success: boolean;
  /** Present only the first time a payment resolves to success. */
  reward?: RewardResult;
}

/** Complete online and manually verified payments through the same ledger path. */
export async function settlePendingPayment(
  tx: Transaction,
  paymentId: string,
  options: { refId?: string | undefined; requireUnexpiredHold?: boolean | undefined } = {},
): Promise<VerifyPaymentResult> {
  const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
  if (!payment) throw new DomainError("NOT_FOUND", "payment not found");
  const [order] = await tx.select().from(orders).where(eq(orders.id, payment.orderId)).for("update");
  if (!order) throw new DomainError("NOT_FOUND", "order not found");
  if (payment.status === "paid") return { orderId: order.id, orderNumber: order.orderNumber, success: true };
  if (payment.status !== "pending" || !holdsReservation(order.status as OrderStatus) || order.deletedAt) {
    throw new DomainError("CONFLICT", "payment no longer belongs to an unpaid active order");
  }
  if (payment.amountRial !== order.totalRial) throw new DomainError("CONFLICT", "payment amount differs from order snapshot");

  const reservations = await tx.select().from(stockReservations)
    .where(and(eq(stockReservations.orderId, order.id), eq(stockReservations.status, "active")))
    .orderBy(stockReservations.id).for("update");
  const totalHeld = reservations.reduce((sum, hold) => sum + hold.quantityG, 0);
  if (reservations.length === 0 || totalHeld !== order.totalWeightG
    || (options.requireUnexpiredHold && reservations.some((hold) => hold.expiresAt <= new Date()))) {
    throw new DomainError("RESERVATION_EXPIRED", "the order no longer has its complete stock hold");
  }

  const heldLotIds = [...new Set(reservations.map((hold) => hold.lotId))];
  await tx.select({ id: lots.id }).from(lots).where(inArray(lots.id, heldLotIds)).orderBy(lots.id).for("update");
  if (order.deliveryMethod === "pickup") {
    if (!order.pickupLocationId) throw new DomainError("CONFLICT", "pickup order has no selected center");
    const centerRows = await tx.select().from(pickupLocationInventory)
      .where(and(eq(pickupLocationInventory.pickupLocationId, order.pickupLocationId), inArray(pickupLocationInventory.lotId, heldLotIds)))
      .orderBy(pickupLocationInventory.lotId).for("update");
    const centerHolds = await pickupReservedByLot(tx, order.pickupLocationId, heldLotIds);
    const neededByLot = new Map<string, number>();
    for (const hold of reservations) neededByLot.set(hold.lotId, (neededByLot.get(hold.lotId) ?? 0) + hold.quantityG);
    for (const [lotId, neededG] of neededByLot) {
      const centerRow = centerRows.find((row) => row.lotId === lotId);
      if (!centerRow || centerRow.quantityOnHandG < Math.max(neededG, centerHolds.get(lotId) ?? 0)) {
        throw new DomainError("OUT_OF_STOCK", "selected pickup center no longer holds the reserved stock");
      }
      await tx.update(pickupLocationInventory).set({
        quantityOnHandG: sql`${pickupLocationInventory.quantityOnHandG} - ${neededG}`,
        updatedAt: new Date(),
      }).where(eq(pickupLocationInventory.id, centerRow.id));
    }
  }

  // Checkout takes lot/center → customer → coupon locks. Rewards also update
  // this customer, so acquire it before the coupon to prevent a second cart
  // and this settlement from waiting on each other's inverted locks.
  const [customer] = await tx.select({ id: customers.id }).from(customers)
    .where(eq(customers.id, order.customerId)).for("update");
  if (!customer) throw new DomainError("NOT_FOUND", "order customer not found");

  // An unpaid order already reserved its coupon use at checkout.
  await consumeReservationsForOrder(tx, order.id, `payment:${payment.authority}`);
  if (order.couponId) {
    await tx.update(coupons).set({ usageCount: sql`${coupons.usageCount} + 1` }).where(eq(coupons.id, order.couponId));
  }
  const current = order.status === "payment_failed" ? "pending_payment" : order.status as OrderStatus;
  await tx.update(orders).set({ status: nextOrderStatus(current, "pay_success"), paidAt: new Date(), updatedAt: new Date() })
    .where(eq(orders.id, order.id));
  await tx.update(payments).set({ status: "paid", refId: options.refId ?? null, verifiedAt: new Date() })
    .where(eq(payments.id, payment.id));
  const reward = await applyPurchaseRewards(tx, order.id);
  return { orderId: order.id, orderNumber: order.orderNumber, success: true, reward };
}

export async function verifyPayment(
  authority: string | undefined,
  siteUrl: string,
  withinTransaction?: (tx: Transaction, result: VerifyPaymentResult) => Promise<void>,
  extra?: { trackingCode?: string | undefined; providerId?: string | undefined; type?: string | undefined; orderId?: string | undefined; amount?: string | undefined },
): Promise<VerifyPaymentResult> {
  let [payment] = authority
    ? await db.select().from(payments).where(eq(payments.authority, authority))
    : [];

  if (!payment && extra?.providerId) {
    [payment] = await db.select().from(payments).where(eq(payments.authority, extra.providerId));
  }
  if (!payment) throw new DomainError("NOT_FOUND", "no payment with this authority", { authority, extra });
  if (payment.provider === "card_to_card") {
    throw new DomainError("FORBIDDEN", "manual receipts cannot be verified by a gateway callback");
  }

  if (payment.provider === "digipay") {
    if (!extra?.providerId || payment.authority !== extra.providerId || !extra.trackingCode
      || !extra.type || !["0", "11", "5", "13", "24"].includes(extra.type)
      || !extra.amount || !/^\d+$/.test(extra.amount) || Number(extra.amount) !== payment.amountRial
      || !Number.isSafeInteger(Number(extra.amount))
      || (extra.orderId !== undefined && extra.orderId !== payment.orderId)) {
      throw new DomainError("VALIDATION", "DigiPay callback does not match its payment attempt");
    }
  }

  // Cheap idempotent replay: already resolved, nothing to call the gateway
  // about again.
  if (payment.status !== "pending") {
    const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId));
    const result = { orderId: payment.orderId, orderNumber: order?.orderNumber ?? "", success: payment.status === "paid" };
    if (withinTransaction) await db.transaction((tx) => withinTransaction(tx, result));
    return result;
  }

  const provider = await resolvePaymentProvider(payment.provider, siteUrl);
  const verifyResult = await provider.verifyPayment(payment.authority, rial(payment.amountRial), extra);

  const result: VerifyPaymentResult = await db.transaction(async (tx) => {
    const [freshPayment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, payment.id))
      .for("update");
    if (!freshPayment) throw new Error("payment disappeared mid-verification");

    // A concurrent delivery of the same callback already resolved it.
    if (freshPayment.status !== "pending") {
      const [order] = await tx.select().from(orders).where(eq(orders.id, freshPayment.orderId));
      const result = {
        orderId: freshPayment.orderId,
        orderNumber: order?.orderNumber ?? "",
        success: freshPayment.status === "paid",
      };
      if (withinTransaction) await withinTransaction(tx, result);
      return result;
    }

    const [order] = await tx.select().from(orders).where(eq(orders.id, freshPayment.orderId)).for("update");
    if (!order) throw new Error("order missing for a pending payment");

    if (verifyResult.success) {
      const result = await settlePendingPayment(tx, freshPayment.id, { refId: verifyResult.refId });
      if (withinTransaction) await withinTransaction(tx, result);
      return result;
    }

    await tx
      .update(payments)
      .set({ status: "failed", failureReason: verifyResult.failureReason })
      .where(eq(payments.id, freshPayment.id));
    await tx
      .update(orders)
      .set({ status: nextOrderStatus(order.status as OrderStatus, "pay_fail") })
      .where(eq(orders.id, order.id));
    const result = { orderId: order.id, orderNumber: order.orderNumber, success: false };
    if (withinTransaction) await withinTransaction(tx, result);
    return result;
  });
  if (result.success && result.reward) {
    const [order] = await db.select().from(orders).where(eq(orders.id, result.orderId));
    if (order) {
      await notifyOrderPaid({
        mobile: order.shipRecipientMobile,
        recipientName: order.shipRecipientName,
        orderNumber: order.orderNumber,
        amountToman: Math.round(payment.amountRial / 10),
        refId: verifyResult.refId || undefined,
      });

      const storeConfig = await getStoreSettings();
      dispatchOrderPaidTelegram(storeConfig, {
        orderNumber: order.orderNumber,
        customerName: order.shipRecipientName,
        refId: verifyResult.refId || "ثبت‌شده",
        totalToman: Math.round(payment.amountRial / 10),
      });
    }
  }
  return result;
}

/** Retry a failed payment on the same order — a fresh gateway attempt, same hold. */
export async function retryPayment(orderId: string, customerId: string, siteUrl: string): Promise<{ redirectUrl: string }> {
  const storeConfig = await getStoreSettings();
  const { order, provider, mobile } = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.customerId, customerId), isNull(orders.deletedAt))).for("update");
    if (!row) throw new DomainError("NOT_FOUND", "order not found", { orderId });
    if (!canHandle(row.status as OrderStatus, "retry_payment")) {
      throw new DomainError("CONFLICT", "this order cannot be retried", { status: row.status });
    }
    const holds = await tx.select().from(stockReservations)
      .where(and(eq(stockReservations.orderId, orderId), eq(stockReservations.status, "active")))
      .orderBy(stockReservations.id).for("update");
    if (holds.length === 0 || holds.some((hold) => hold.expiresAt <= new Date())
      || holds.reduce((sum, hold) => sum + hold.quantityG, 0) !== row.totalWeightG) {
      throw new DomainError("RESERVATION_EXPIRED", "stock hold expired before payment retry");
    }
    const [lastPayment] = await tx.select().from(payments).where(eq(payments.orderId, orderId))
      .orderBy(sql`${payments.requestedAt} desc`).limit(1);
    const providerName = lastPayment?.provider === "digipay" || row.paymentMethod === "digipay" ? "digipay" : "online";
    // Configuration checks do no network I/O and must pass before changing status.
    const provider = getPaymentProvider(providerName, siteUrl, storeConfig);
    const [customer] = await tx.select({ mobile: customers.mobile }).from(customers).where(eq(customers.id, customerId));
    if (!customer) throw new DomainError("NOT_FOUND");
    await tx
      .update(orders)
      .set({ status: nextOrderStatus(row.status as OrderStatus, "retry_payment") })
      .where(eq(orders.id, orderId));
    return { order: row, provider, mobile: customer.mobile };
  });
  return { redirectUrl: await startGatewayAttempt({ id: order.id, orderNumber: order.orderNumber,
    totalRial: order.totalRial, mobile }, provider, siteUrl) };

}

/** Explicit cancellation, e.g. from an order-detail "cancel" action. */
export async function cancelOrder(
  orderId: string,
  customerId: string,
  withinTransaction?: (tx: Transaction) => Promise<void>,
): Promise<void> {
  const cancelledOrder = await db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.customerId, customerId)))
      .for("update");
    if (!order) throw new DomainError("NOT_FOUND", "order not found", { orderId });
    if (!canHandle(order.status as OrderStatus, "expire")) {
      throw new DomainError("CONFLICT", "this order can no longer be cancelled", { status: order.status });
    }
    await tx
      .update(orders)
      .set({ status: nextOrderStatus(order.status as OrderStatus, "expire") })
      .where(eq(orders.id, orderId));
    await releaseReservationsForOrder(tx, orderId);
    await refundPointsForOrder(tx, orderId);
    if (withinTransaction) await withinTransaction(tx);
    return order;
  });

  if (cancelledOrder) {
    await notifyOrderCancelled({
      mobile: cancelledOrder.shipRecipientMobile,
      recipientName: cancelledOrder.shipRecipientName,
      orderNumber: cancelledOrder.orderNumber,
    });
  }
}

export type { OrderStatus };
