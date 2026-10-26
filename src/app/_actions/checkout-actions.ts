"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "../../db/client";
import { addresses } from "../../db/schema/index";
import { loadEnv } from "../../globals/config";
import { DomainError } from "../../globals/errors";
import { rial } from "../../globals/money";
import { grams } from "../../globals/weight";
import { cancelOrder, placeOrder, retryPayment } from "../../modules/checkout/checkout";
import {
  getActiveShippingMethods,
  getActiveShippingZones,
  matchZoneForProvince,
  calculateDynamicShippingQuote,
} from "../../modules/shipping/queries";
import { getCartSummary, getCurrentCustomer } from "../lib/session";
import type { ActionResult } from "./identity-actions";

/**
 * Places the order and redirects straight to the payment gateway. A thrown
 * DomainError (out of stock, an address that vanished) is returned as a
 * message instead of raising, because `redirect()` inside the try below
 * would otherwise be swallowed by a catch — Next's redirect works by
 * throwing a special error, and it must be allowed to propagate.
 */
export async function placeOrderAction(formData: FormData): Promise<ActionResult> {
  const customer = await getCurrentCustomer();
  if (!customer) return { ok: false, error: "برای ثبت سفارش ابتدا وارد شوید." };

  const cartId = String(formData.get("cartId") ?? "");
  const addressId = String(formData.get("addressId") ?? "");
  const shippingMethod = String(formData.get("shippingMethod") ?? "post");
  const pointsToRedeem = Number(formData.get("pointsToRedeem") ?? 0) || 0;
  const deliveryMethod = String(formData.get("deliveryMethod") ?? "shipping") as "shipping" | "pickup";
  const pickupLocationId = String(formData.get("pickupLocationId") ?? "").trim() || undefined;
  const couponCode = String(formData.get("couponCode") ?? "").trim() || undefined;
  const paymentMethod = String(formData.get("paymentMethod") ?? "online") as "online" | "digipay" | "card_to_card";
  const receiptTrackingCode = String(formData.get("receiptTrackingCode") ?? "").trim() || undefined;
  const receiptImageUrl = String(formData.get("receiptImageUrl") ?? "").trim() || undefined;
  const receiptNote = String(formData.get("receiptNote") ?? "").trim() || undefined;
  const cardLastFour = String(formData.get("cardLastFour") ?? "").trim() || undefined;

  if (!cartId || !addressId) return { ok: false, error: "سبد خرید یا آدرس نامعتبر است." };
  const ownCart = await getCartSummary();
  if (ownCart.cartId !== cartId) return { ok: false, error: "سبد خرید یا آدرس نامعتبر است." };

  const env = loadEnv();
  let redirectUrl: string;
  try {
    const result = await placeOrder({
      cartId,
      customerId: customer.id,
      addressId,
      shippingMethod,
      pointsToRedeem,
      deliveryMethod,
      pickupLocationId,
      couponCode,
      paymentMethod,
      receiptTrackingCode,
      receiptImageUrl,
      receiptNote,
      cardLastFour,
      siteUrl: env.SITE_URL,
    });
    redirectUrl = result.redirectUrl;
  } catch (error) {
    if ((error as any)?.digest?.startsWith?.("NEXT_REDIRECT")) {
      throw error;
    }
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    console.error("placeOrderAction error:", error);
    return { ok: false, error: "خطایی در ثبت سفارش رخ داد. لطفاً دوباره تلاش کنید." };
  }

  // The gateway URL is absolute; our fake gateway's is same-origin. Either
  // way `redirect()` sends the browser there directly. The cart row itself
  // was already emptied by placeOrder; the cookie is left as-is for next time.
  redirect(redirectUrl);
}

export async function retryPaymentAction(formData: FormData): Promise<void> {
  const customer = await getCurrentCustomer();
  if (!customer) throw new DomainError("UNAUTHENTICATED");
  const orderId = String(formData.get("orderId") ?? "");
  if (!orderId) return;
  const env = loadEnv();
  const { redirectUrl } = await retryPayment(orderId, customer.id, env.SITE_URL);
  redirect(redirectUrl);
}

export async function cancelOrderAction(formData: FormData): Promise<void> {
  const customer = await getCurrentCustomer();
  if (!customer) return;
  const orderId = String(formData.get("orderId") ?? "");
  if (!orderId) return;
  await cancelOrder(orderId, customer.id);
  redirect(`/orders/${orderId}`);
}

export interface ShippingPreview {
  feeRial: number;
  isFree: boolean;
  isFreight?: boolean | undefined;
}

export async function previewShippingAction(
  addressId: string,
  totalWeightG: number,
  subtotalRial: number,
  method: string = "post",
): Promise<ShippingPreview | null> {
  const customer = await getCurrentCustomer();
  if (!customer || !Number.isSafeInteger(totalWeightG) || totalWeightG <= 0
    || !Number.isSafeInteger(subtotalRial) || subtotalRial < 0) return null;
  const [address] = await db.select().from(addresses)
    .where(and(eq(addresses.id, addressId), eq(addresses.customerId, customer.id)));
  if (!address) return null;

  const [activeMethods, activeZones] = await Promise.all([
    getActiveShippingMethods(),
    getActiveShippingZones(),
  ]);

  const selectedMethod = activeMethods.find((m) => m.code === method);
  if (!selectedMethod || selectedMethod.code === "in_person") return null;
  const zone = matchZoneForProvince(address.province, activeZones);

  const quote = calculateDynamicShippingQuote({
    totalWeightG: grams(totalWeightG),
    zone,
    method: selectedMethod,
    subtotalRial: rial(subtotalRial),
    globalFreeShippingThresholdRial: rial(loadEnv().FREE_SHIPPING_THRESHOLD_RIAL),
  });
  return { feeRial: quote.feeRial, isFree: quote.isFree, isFreight: quote.isFreight };
}
