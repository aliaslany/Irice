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
import { previewCheckoutItems, type CheckoutItemsPreview } from "../../modules/checkout/preview";

export type { CheckoutItemsPreview } from "../../modules/checkout/preview";

export async function previewCheckoutItemsAction(cartId: string, pickupLocationId?: string): Promise<
  { ok: true; quote: CheckoutItemsPreview } | { ok: false; error: string }
> {
  const customer = await getCurrentCustomer();
  if (!customer) return { ok: false, error: "برای محاسبه مبلغ سفارش ابتدا وارد شوید." };
  const ownCart = await getCartSummary();
  if (ownCart.cartId !== cartId) return { ok: false, error: "سبد خرید معتبر نیست. صفحه را تازه کنید." };
  try {
    return { ok: true, quote: await previewCheckoutItems(cartId, customer.id, pickupLocationId) };
  } catch (error) {
    return { ok: false, error: error instanceof DomainError ? error.messageFa : "محاسبه قیمت و موجودی انجام نشد. دوباره تلاش کنید." };
  }
}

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
  const bankAccountId = String(formData.get("bankAccountId") ?? "").trim() || undefined;
  const bankAccountUpdatedAt = String(formData.get("bankAccountUpdatedAt") ?? "").trim() || undefined;
  const subtotalValue = formData.get("expectedSubtotalRial");
  const totalValue = formData.get("expectedTotalRial");
  const expectedSubtotalRial = typeof subtotalValue === "string" && /^\d+$/.test(subtotalValue) ? Number(subtotalValue) : NaN;
  const expectedTotalRial = typeof totalValue === "string" && /^\d+$/.test(totalValue) ? Number(totalValue) : NaN;
  if (!Number.isSafeInteger(expectedSubtotalRial) || !Number.isSafeInteger(expectedTotalRial)) {
    return { ok: false, error: "مبلغ سفارش آماده نیست. صفحه را تازه کنید و دوباره تلاش کنید." };
  }

  if (!cartId || !addressId) return { ok: false, error: "سبد خرید یا آدرس نامعتبر است." };
  const ownCart = await getCartSummary();
  if (ownCart.cartId !== cartId) return { ok: false, error: "سبد خرید یا آدرس نامعتبر است." };

  const { getStorePaymentSettings } = await import("../../modules/settings/store-settings");
  const paymentSettings = await getStorePaymentSettings();

  if (paymentMethod === "online") {
    if (!paymentSettings.online.enabled) {
      return { ok: false, error: "روش پرداخت آنلاین در حال حاضر غیرفعال است. لطفاً شیوه دیگری را انتخاب کنید." };
    }
    if (paymentSettings.online.minAmountRial && expectedTotalRial < paymentSettings.online.minAmountRial) {
      return { ok: false, error: `حداقل مبلغ برای پرداخت آنلاین ${(paymentSettings.online.minAmountRial / 10).toLocaleString("fa-IR")} تومان است.` };
    }
    if (paymentSettings.online.maxAmountRial && expectedTotalRial > paymentSettings.online.maxAmountRial) {
      return { ok: false, error: `حداکثر مبلغ برای پرداخت آنلاین ${(paymentSettings.online.maxAmountRial / 10).toLocaleString("fa-IR")} تومان است.` };
    }
  } else if (paymentMethod === "card_to_card") {
    if (!paymentSettings.cardToCard.enabled) {
      return { ok: false, error: "روش کارت‌به‌کارت در حال حاضر غیرفعال است. لطفاً پرداخت آنلاین را انتخاب کنید." };
    }
    if (paymentSettings.cardToCard.minAmountRial && expectedTotalRial < paymentSettings.cardToCard.minAmountRial) {
      return { ok: false, error: `حداقل مبلغ برای کارت‌به‌کارت ${(paymentSettings.cardToCard.minAmountRial / 10).toLocaleString("fa-IR")} تومان است.` };
    }
    if (paymentSettings.cardToCard.maxAmountRial && expectedTotalRial > paymentSettings.cardToCard.maxAmountRial) {
      return { ok: false, error: `حداکثر مبلغ برای کارت‌به‌کارت ${(paymentSettings.cardToCard.maxAmountRial / 10).toLocaleString("fa-IR")} تومان است.` };
    }
  } else if (paymentMethod === "digipay") {
    if (!paymentSettings.installments.enabled) {
      return { ok: false, error: "خرید اقساطی در حال حاضر غیرفعال است." };
    }
    if (paymentSettings.installments.minAmountRial && expectedTotalRial < paymentSettings.installments.minAmountRial) {
      return { ok: false, error: `حداقل مبلغ برای خرید اقساطی ${(paymentSettings.installments.minAmountRial / 10).toLocaleString("fa-IR")} تومان است.` };
    }
    if (paymentSettings.installments.maxAmountRial && expectedTotalRial > paymentSettings.installments.maxAmountRial) {
      return { ok: false, error: `حداکثر مبلغ برای خرید اقساطی ${(paymentSettings.installments.maxAmountRial / 10).toLocaleString("fa-IR")} تومان است.` };
    }
  }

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
      bankAccountId,
      bankAccountUpdatedAt,
      expectedSubtotalRial,
      expectedTotalRial,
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

export async function retryPaymentAction(formData: FormData): Promise<ActionResult | void> {
  const customer = await getCurrentCustomer();
  if (!customer) return { ok: false, error: "برای پرداخت سفارش ابتدا وارد شوید." };
  const orderId = String(formData.get("orderId") ?? "");
  if (!orderId) return;
  const env = loadEnv();
  let redirectUrl: string;
  try {
    ({ redirectUrl } = await retryPayment(orderId, customer.id, env.SITE_URL));
  } catch (error) {
    return { ok: false, error: error instanceof DomainError ? error.messageFa : "ارتباط با درگاه برقرار نشد. دوباره تلاش کنید." };
  }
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
