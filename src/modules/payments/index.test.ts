import { beforeEach, describe, expect, it, vi } from "vitest";

const environment = vi.hoisted(() => ({
  NODE_ENV: "production",
  ZARINPAL_MERCHANT_ID: undefined as string | undefined,
  ZARINPAL_SANDBOX: true,
  ALLOW_DEV_OTP_PEEK: false,
  ALLOW_FAKE_PAYMENTS: false,
}));

vi.mock("../../globals/config", () => ({ loadEnv: () => environment }));

import { defaultPaymentProvider, digipayPaymentProvider, digipaySupportsInstallments, isDigipayConfigured, resetPaymentProviderCache } from "./index";

beforeEach(() => {
  resetPaymentProviderCache();
  environment.NODE_ENV = "production";
  environment.ZARINPAL_MERCHANT_ID = undefined;
  environment.ALLOW_DEV_OTP_PEEK = false;
  environment.ALLOW_FAKE_PAYMENTS = false;
});

describe("payment provider configuration", () => {
  it("does not silently complete live orders through the fake provider", () => {
    expect(() => defaultPaymentProvider("https://azdast.ir")).toThrow("online payment is not configured");
  });

  it("does not enable simulated payments just because the OTP test endpoint is enabled", () => {
    environment.ALLOW_DEV_OTP_PEEK = true;
    expect(() => defaultPaymentProvider("https://azdast.ir")).toThrow("online payment is not configured");
  });

  it("keeps the fake provider available for explicit local/CI runs", () => {
    environment.NODE_ENV = "test";
    expect(defaultPaymentProvider("http://localhost:3000").name).toBe("fake");
    resetPaymentProviderCache();
    environment.NODE_ENV = "production";
    environment.ALLOW_FAKE_PAYMENTS = true;
    expect(defaultPaymentProvider("http://localhost:3000").name).toBe("fake");
  });

  it("selects the configured merchant provider in production", () => {
    environment.ZARINPAL_MERCHANT_ID = "00000000-0000-0000-0000-000000000001";
    expect(defaultPaymentProvider("https://azdast.ir").name).toBe("zarinpal");
  });

  it("requires four nonempty real merchant values before offering DigiPay", () => {
    expect(isDigipayConfigured({})).toBe(false);
    const config = { DIGIPAY_CLIENT_ID: "merchant", DIGIPAY_CLIENT_SECRET: "secret", DIGIPAY_USERNAME: "user", DIGIPAY_PASSWORD: "pass" };
    expect(isDigipayConfigured(config)).toBe(true);
    for (const field of Object.keys(config)) expect(isDigipayConfigured({ ...config, [field]: "  " })).toBe(false);
    expect(digipaySupportsInstallments(config)).toBe(false);
    expect(digipaySupportsInstallments({ ...config, DIGIPAY_SELLER_ID: "seller", DIGIPAY_SUPPLIER_ID: "supplier", DIGIPAY_CATEGORY_ID: "rice" })).toBe(true);
  });

  it("rejects unconfigured DigiPay before issuing an outbound request", () => {
    const outbound = vi.fn();
    vi.stubGlobal("fetch", outbound);
    try {
      expect(() => digipayPaymentProvider("https://azdast.ir")).toThrow("CONFIGURATION_MISSING");
      expect(outbound).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("supports DB store_settings overrides for DigiPay and ZarinPal without env vars", () => {
    expect(isDigipayConfigured({}, {
      digipayClientId: "db-client",
      digipayClientSecret: "db-secret",
      digipayUsername: "db-user",
      digipayPassword: "db-password",
    })).toBe(true);
    expect(digipaySupportsInstallments({}, {
      digipayClientId: "db-client",
      digipayClientSecret: "db-secret",
      digipayUsername: "db-user",
      digipayPassword: "db-password",
      digipaySellerId: "seller",
      digipaySupplierId: "supplier",
      digipayCategoryId: "rice",
    })).toBe(true);
    expect(digipayPaymentProvider("https://azdast.ir", {
      digipayClientId: "db-client",
      digipayClientSecret: "db-secret",
      digipayUsername: "db-user",
      digipayPassword: "db-password",
    }).name).toBe("digipay");
    expect(defaultPaymentProvider("https://azdast.ir", {
      onlinePaymentMerchantId: "11111111-1111-1111-1111-111111111111",
      onlinePaymentSandbox: false,
    }).name).toBe("zarinpal");
  });
});
