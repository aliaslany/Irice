import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CheckoutForm } from "./CheckoutForm";
import type { PickupLocation } from "../../db/schema/index";

vi.mock("../_actions/checkout-actions", () => ({ placeOrderAction: vi.fn(), previewShippingAction: vi.fn() }));

const method = { code: "post", titleFa: "پست فعال", subtitleFa: "ارسال", badgeFa: "پست", estimatedDays: "۳ روز", isActive: true };
const inPerson = { ...method, code: "in_person", titleFa: "دریافت حضوری" };
const pickup: PickupLocation = {
  id: "pickup-1", titleFa: "انبار اصلی", province: "تهران", city: "تهران", addressFa: "آدرس انبار",
  phone: "02100000000", operatingHoursFa: "۹ تا ۱۷", estimatedReadyTimeFa: "۲ ساعت", mapUrl: null,
  isActive: true, sortOrder: 0, createdAt: new Date(), deletedAt: null,
};
const base = {
  cartId: "cart", addresses: [{ id: "address", recipientName: "خریدار", province: "تهران", city: "تهران", line1: "نشانی" }],
  defaultAddressId: "address", maxPoints: 0, maxDiscountRial: 0,
  subtotalRial: 1_000_000, totalWeightG: 1000,
  initialShipping: { feeRial: 100_000, isFree: false },
};

describe("Checkout delivery availability", () => {
  it("does not revive delivery methods or permit checkout when all methods are disabled", () => {
    const html = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [], initialShipping: null }));
    expect(html).toContain("در حال حاضر روش فعالی برای ارسال ثبت نشده است");
    expect(html).not.toContain('name="shippingMethodSelection"');
    expect(html).not.toContain("🏢 تحویل حضوری در انبار");
    expect(html).toContain("پس از تأیید روش تحویل");
    expect(html).toMatch(/type="submit" disabled=""/);
  });

  it("keeps in-person pickup separate from shipping and hides pickup without active centers", () => {
    const html = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [method, inPerson] }));
    const shippingChoices = html.match(/<input[^>]*name="shippingMethodSelection"[^>]*>/g) ?? [];
    expect(shippingChoices).toHaveLength(1);
    expect(shippingChoices[0]).toContain('value="post"');
    expect(html).not.toContain("🏢 تحویل حضوری در انبار");
  });

  it("permits pickup only when both an active method and an active center exist", () => {
    const enabled = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [method, inPerson], pickupLocations: [pickup] }));
    expect(enabled).toContain("🏢 تحویل حضوری در انبار");
    const disabled = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [method], pickupLocations: [pickup] }));
    expect(disabled).not.toContain("🏢 تحویل حضوری در انبار");
    const closed = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [inPerson], pickupLocations: [{ ...pickup, isActive: false }] }));
    expect(closed).not.toContain("🏢 تحویل حضوری در انبار");
  });
});
