import { beforeEach, describe, expect, it, vi } from "vitest";

const environment = vi.hoisted(() => ({
  NODE_ENV: "production",
  ZARINPAL_MERCHANT_ID: undefined as string | undefined,
  ZARINPAL_SANDBOX: true,
  ALLOW_DEV_OTP_PEEK: false,
  ALLOW_FAKE_PAYMENTS: false,
}));

vi.mock("../../globals/config", () => ({ loadEnv: () => environment }));

import { defaultPaymentProvider, resetPaymentProviderCache } from "./index";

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
});
