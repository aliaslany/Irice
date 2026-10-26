import { loadEnv } from "../../globals/config";
import { DomainError } from "../../globals/errors";
import { FakePaymentProvider } from "./fake";
import type { PaymentProvider } from "./provider";
import { ZarinpalProvider } from "./zarinpal";
import { DigipayProvider } from "./digipay";

export * from "./provider";
export { FakePaymentProvider, recordFakeOutcome } from "./fake";
export { ZarinpalProvider } from "./zarinpal";
export { DigipayProvider } from "./digipay";

let cachedDefault: PaymentProvider | undefined;
let cachedDigipay: PaymentProvider | undefined;

/** Production requires a merchant; disposable previews can explicitly opt into fake payments. */
export function defaultPaymentProvider(siteUrl: string): PaymentProvider {
  if (cachedDefault) return cachedDefault;
  const env = loadEnv();
  if (!env.ZARINPAL_MERCHANT_ID && env.NODE_ENV === "production" && !env.ALLOW_FAKE_PAYMENTS) {
    throw new DomainError("PAYMENT_FAILED", "online payment is not configured");
  }
  cachedDefault = env.ZARINPAL_MERCHANT_ID
    ? new ZarinpalProvider(env.ZARINPAL_MERCHANT_ID, env.ZARINPAL_SANDBOX)
    : new FakePaymentProvider(siteUrl);
  return cachedDefault;
}

/** DigiPay provider instance initialized with environment settings. */
export function digipayPaymentProvider(_siteUrl: string): PaymentProvider {
  if (cachedDigipay) return cachedDigipay;
  const env = loadEnv();
  cachedDigipay = new DigipayProvider({
    clientId: env.DIGIPAY_CLIENT_ID,
    clientSecret: env.DIGIPAY_CLIENT_SECRET,
    username: env.DIGIPAY_USERNAME,
    password: env.DIGIPAY_PASSWORD,
    sandbox: env.DIGIPAY_SANDBOX,
  });
  return cachedDigipay;
}

/** Selects payment provider by name ("digipay", "zarinpal", "fake", etc.). */
export function getPaymentProvider(providerName: string, siteUrl: string): PaymentProvider {
  if (providerName === "digipay") {
    return digipayPaymentProvider(siteUrl);
  }
  return defaultPaymentProvider(siteUrl);
}

export function resetPaymentProviderCache(): void {
  cachedDefault = undefined;
  cachedDigipay = undefined;
}
