import { loadEnv, type Env } from "../../globals/config";
import { DomainError } from "../../globals/errors";
import { FakePaymentProvider } from "./fake";
import type { PaymentProvider } from "./provider";
import { ZarinpalProvider } from "./zarinpal";
import { DigipayError, DigipayProvider } from "./digipay";

export * from "./provider";
export { FakePaymentProvider, recordFakeOutcome } from "./fake";
export { ZarinpalProvider } from "./zarinpal";
export { DigipayError, DigipayProvider } from "./digipay";

let cachedDefault: PaymentProvider | undefined;
let cachedDigipay: PaymentProvider | undefined;

type DigipayEnvironment = Pick<Env, "DIGIPAY_CLIENT_ID" | "DIGIPAY_CLIENT_SECRET" | "DIGIPAY_USERNAME" | "DIGIPAY_PASSWORD">;
export function isDigipayConfigured(env: DigipayEnvironment = loadEnv()): boolean {
  return [env.DIGIPAY_CLIENT_ID, env.DIGIPAY_CLIENT_SECRET, env.DIGIPAY_USERNAME, env.DIGIPAY_PASSWORD]
    .every((value) => typeof value === "string" && value.trim().length > 0);
}

export function digipaySupportsInstallments(
  env: DigipayEnvironment & Pick<Env, "DIGIPAY_SELLER_ID" | "DIGIPAY_SUPPLIER_ID" | "DIGIPAY_CATEGORY_ID"> = loadEnv(),
): boolean {
  return isDigipayConfigured(env) && [env.DIGIPAY_SELLER_ID, env.DIGIPAY_SUPPLIER_ID, env.DIGIPAY_CATEGORY_ID]
    .every((value) => typeof value === "string" && value.trim().length > 0);
}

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
  if (!isDigipayConfigured(env)) throw new DigipayError("CONFIGURATION_MISSING", "configuration");
  cachedDigipay = new DigipayProvider({
    clientId: env.DIGIPAY_CLIENT_ID!,
    clientSecret: env.DIGIPAY_CLIENT_SECRET!,
    username: env.DIGIPAY_USERNAME,
    password: env.DIGIPAY_PASSWORD,
    sandbox: env.DIGIPAY_SANDBOX,
    ...(digipaySupportsInstallments(env) ? { basket: {
      sellerId: env.DIGIPAY_SELLER_ID!, supplierId: env.DIGIPAY_SUPPLIER_ID!, categoryId: env.DIGIPAY_CATEGORY_ID!,
    } } : {}),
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
