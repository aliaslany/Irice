import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BankAccountDetails, CheckoutForm } from "./CheckoutForm";
import type { PickupLocation } from "../../db/schema/index";
import type { PublicBankAccount } from "../../modules/payments/bank-accounts";

vi.mock("../_actions/checkout-actions", () => ({ placeOrderAction: vi.fn(), previewShippingAction: vi.fn(), previewCheckoutItemsAction: vi.fn() }));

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
const account: PublicBankAccount = {
  id: "merchant-account", bankName: "بانک حساب فروشگاه", accountHolder: "صاحب حساب ثبت‌شده",
  cardNumber: "6037997512345678", iban: "IR810170000000123456789012", instructions: "نام سفارش را در توضیحات واریز بنویسید.",
  updatedAt: "2026-10-26T09:00:00.000Z",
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

  it("does not submit or display a global cart subtotal as the selected center's confirmed price", () => {
    const html = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [inPerson], pickupLocations: [pickup] }));
    expect(html).toContain("در حال بررسی قیمت و موجودی برای روش تحویل انتخاب‌شده");
    expect(html).toContain('name="expectedSubtotalRial" value=""');
    expect(html).toContain('name="expectedTotalRial" value=""');
    expect(html).toMatch(/type="submit" disabled=""/);
  });
});

describe("Checkout payment availability and account details", () => {
  function paymentInput(html: string, value: string): string {
    return (html.match(/<input[^>]*name="paymentMethodOption"[^>]*>/g) ?? []).find((input) => input.includes(`value="${value}"`)) ?? "";
  }

  it("disables unavailable payment options and never displays legacy account numbers", () => {
    const html = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [method] }));
    expect(paymentInput(html, "digipay")).toContain('disabled=""');
    expect(paymentInput(html, "card_to_card")).toContain('disabled=""');
    expect(paymentInput(html, "online")).not.toContain('disabled=""');
    expect(html).toContain("پرداخت با دیجی‌پی در حال حاضر در دسترس نیست");
    expect(html).toContain("کارت‌به‌کارت در حال حاضر در دسترس نیست");
    expect(html).not.toContain("۶۰۳۷-۹۹۷۹-۵۰۱۱-۲۲۳۳");
    expect(html).not.toContain("IR72");
    expect(html).not.toContain("CLIENT_SECRET");
    expect(html).not.toContain("۴ قسط");
  });

  it("enables configured payment options without advertising installments for generic DigiPay", () => {
    const html = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [method], bankAccount: account, digipayAvailable: true }));
    expect(paymentInput(html, "digipay")).not.toContain('disabled=""');
    expect(paymentInput(html, "card_to_card")).not.toContain('disabled=""');
    expect(html).toContain("پرداخت از طریق درگاه دیجی‌پی");
    expect(html).not.toContain("اقساطی و اعتباری");
    expect(html).not.toContain("بدون ضامن");
  });

  it("advertises installment availability only when explicitly enabled by the server", () => {
    const html = renderToStaticMarkup(createElement(CheckoutForm, { ...base, availableShippingMethods: [method], digipayAvailable: true, digipayInstallmentsAvailable: true }));
    expect(html).toContain("پرداخت اقساطی برای دارندگان اعتبار دیجی‌پی");
  });

  it("renders the server-selected recipient and instructions using the shared chooser/modal view", () => {
    const html = renderToStaticMarkup(createElement(BankAccountDetails, { account }));
    expect(html).toContain("بانک حساب فروشگاه");
    expect(html).toContain("صاحب حساب ثبت‌شده");
    expect(html).toContain("6037 9975 1234 5678");
    expect(html).toContain(account.iban);
    expect(html).toContain(account.instructions);
    expect(html).toContain("۰۹۹۱۷۵۴۰۳۵۰");
    expect(html).toContain("۰۹۹۲۲۴۳۴۳۳۸");
    const withoutIban = renderToStaticMarkup(createElement(BankAccountDetails, { account: { ...account, iban: null, instructions: null } }));
    expect(withoutIban).not.toContain("شماره شبا");
    expect(withoutIban).not.toContain(account.iban);
  });

  it("respects dynamic store payment settings to disable online gateway and customize titles", () => {
    const html = renderToStaticMarkup(
      createElement(CheckoutForm, {
        ...base,
        availableShippingMethods: [method],
        bankAccount: account,
        paymentSettings: {
          online: {
            enabled: false,
            title: "درگاه بانکی سداد",
            description: "به صورت موقت غیرفعال",
            merchantId: null,
            sandbox: false,
            minAmountRial: null,
            maxAmountRial: null,
          },
          cardToCard: {
            enabled: true,
            title: "انتقال وجه کارت به کارت",
            description: "واریز به حساب سپه",
            reservationHours: 24,
            minAmountRial: null,
            maxAmountRial: null,
          },
          installments: {
            enabled: false,
            title: "اقساطی",
            description: "غیرفعال",
            provider: "digipay",
            minAmountRial: null,
            maxAmountRial: null,
            isConfigured: false,
          },
        },
      })
    );
    expect(paymentInput(html, "online")).toContain('disabled=""');
    expect(html).toContain("درگاه بانکی سداد");
    expect(html).toContain("به صورت موقت غیرفعال");
    expect(paymentInput(html, "card_to_card")).not.toContain('disabled=""');
    expect(html).toContain("انتقال وجه کارت به کارت");
    expect(html).toContain("واریز به حساب سپه");
  });

  it("enables DigiPay from DB paymentSettings.installments.isConfigured even without digipayAvailable prop", () => {
    const html = renderToStaticMarkup(
      createElement(CheckoutForm, {
        ...base,
        availableShippingMethods: [method],
        paymentSettings: {
          online: {
            enabled: true,
            title: "پرداخت آنلاین",
            description: "توضیح",
            merchantId: null,
            sandbox: false,
            minAmountRial: null,
            maxAmountRial: null,
          },
          cardToCard: {
            enabled: true,
            title: "کارت به کارت",
            description: "توضیح",
            reservationHours: 4,
            minAmountRial: null,
            maxAmountRial: null,
          },
          installments: {
            enabled: true,
            title: "",
            description: "",
            provider: "digipay",
            minAmountRial: null,
            maxAmountRial: null,
            isConfigured: true,
            supportsInstallments: true,
          },
        },
      })
    );
    expect(paymentInput(html, "digipay")).not.toContain('disabled=""');
    expect(html).toContain("پرداخت اقساطی برای دارندگان اعتبار دیجی‌پی");
  });
});
