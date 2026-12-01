"use client";

export interface GaItem {
  item_id: string;
  item_name: string;
  item_category?: string | undefined;
  item_variant?: string | undefined;
  price?: number | undefined;
  quantity?: number | undefined;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const UTM_STORAGE_KEY = "azdast_utm";

export interface StoredUtm {
  utm_source?: string | undefined;
  utm_medium?: string | undefined;
  utm_campaign?: string | undefined;
  utm_term?: string | undefined;
  utm_content?: string | undefined;
  landing_path?: string | undefined;
  captured_at?: string | undefined;
}

/** Convert Rial to Toman for readable GA4 revenue figures in Iran (matching storefront copy). */
export function rialToTomanNumber(amountRial: number | null | undefined): number {
  if (!amountRial || !Number.isFinite(amountRial)) return 0;
  return Math.round(amountRial / 10);
}

export function captureUtmParams(): StoredUtm | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const keys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
    const found: StoredUtm = {};
    let hasAny = false;
    for (const k of keys) {
      const val = params.get(k)?.trim();
      if (val) {
        found[k] = val.slice(0, 128);
        hasAny = true;
      }
    }
    if (hasAny) {
      found.landing_path = window.location.pathname;
      found.captured_at = new Date().toISOString();
      window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(found));
      return found;
    }
    const existing = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    return existing ? (JSON.parse(existing) as StoredUtm) : null;
  } catch {
    return null;
  }
}

export function emitGtagEvent(eventName: string, params: Record<string, unknown>): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  try {
    window.gtag("event", eventName, params);
  } catch {
    // Analytics must never interrupt shopping UX.
  }
}

export function trackViewItem(item: GaItem, valueRial: number | null | undefined): void {
  emitGtagEvent("view_item", {
    currency: "IRR",
    value: valueRial ?? 0,
    items: [item],
  });
}

export function trackAddToCart(item: GaItem, valueRial: number | null | undefined): void {
  emitGtagEvent("add_to_cart", {
    currency: "IRR",
    value: valueRial ?? 0,
    items: [item],
  });
}

export function trackViewCart(items: GaItem[], totalRial: number): void {
  emitGtagEvent("view_cart", {
    currency: "IRR",
    value: totalRial,
    items,
  });
}

export function trackBeginCheckout(items: GaItem[], totalRial: number, coupon?: string): void {
  emitGtagEvent("begin_checkout", {
    currency: "IRR",
    value: totalRial,
    ...(coupon ? { coupon } : {}),
    items,
  });
}

export function trackAddPaymentInfo(paymentType: string, totalRial: number, items: GaItem[], coupon?: string): void {
  emitGtagEvent("add_payment_info", {
    currency: "IRR",
    value: totalRial,
    payment_type: paymentType,
    ...(coupon ? { coupon } : {}),
    items,
  });
}

export function trackPurchaseOnce(params: {
  transactionId: string;
  orderNumber: string;
  valueRial: number;
  shippingRial: number;
  items: GaItem[];
}): void {
  if (typeof window === "undefined") return;
  const dedupeKey = `azdast_ga_purchase:${params.transactionId}`;
  try {
    if (window.sessionStorage.getItem(dedupeKey)) return;
    window.sessionStorage.setItem(dedupeKey, "1");
  } catch {
    // Proceed cleanly even if sessionStorage is restricted.
  }
  const utm = captureUtmParams();
  emitGtagEvent("purchase", {
    transaction_id: params.orderNumber || params.transactionId,
    currency: "IRR",
    value: params.valueRial,
    shipping: params.shippingRial,
    items: params.items,
    ...(utm?.utm_source ? { traffic_source: utm.utm_source } : {}),
    ...(utm?.utm_campaign ? { campaign: utm.utm_campaign } : {}),
  });
}
