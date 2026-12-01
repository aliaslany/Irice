import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  rialToTomanNumber,
  trackAddToCart,
  trackPurchaseOnce,
} from "./gtag";

describe("GA4 analytics tracking helpers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("converts rials to whole Tomans accurately", () => {
    expect(rialToTomanNumber(5_930_000)).toBe(593_000);
    expect(rialToTomanNumber(null)).toBe(0);
  });

  it("emits add_to_cart safely when window.gtag exists", () => {
    const gtagMock = vi.fn();
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      gtag: gtagMock,
      location: { search: "", pathname: "/" },
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });

    trackAddToCart(
      { item_id: "domsiah", item_name: "دمسیاه", item_variant: "10000g", price: 5_000_000, quantity: 1 },
      5_000_000,
    );

    expect(gtagMock).toHaveBeenCalledWith(
      "event",
      "add_to_cart",
      expect.objectContaining({
        currency: "IRR",
        value: 5_000_000,
      }),
    );
  });

  it("deduplicates purchase events per order transactionId in sessionStorage", () => {
    const gtagMock = vi.fn();
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      gtag: gtagMock,
      location: { search: "?utm_source=torob&utm_campaign=rice1405", pathname: "/orders/123" },
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });

    const payload = {
      transactionId: "order-uuid-1",
      orderNumber: "AZD-1001",
      valueRial: 5_000_000,
      shippingRial: 250_000,
      items: [{ item_id: "domsiah", item_name: "دمسیاه", price: 5_000_000, quantity: 1 }],
    };

    trackPurchaseOnce(payload);
    trackPurchaseOnce(payload);

    expect(gtagMock).toHaveBeenCalledTimes(1);
    expect(gtagMock).toHaveBeenCalledWith(
      "event",
      "purchase",
      expect.objectContaining({
        transaction_id: "AZD-1001",
        value: 5_000_000,
        shipping: 250_000,
        traffic_source: "torob",
        campaign: "rice1405",
      }),
    );
  });
});
