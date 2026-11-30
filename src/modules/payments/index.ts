import type { StoreSettings } from "../../db/schema/settings";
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

export type OnlineSettingsOverrides = Pick<Partial<StoreSettings>, "onlinePaymentMerchantId" | "onlinePaymentSandbox">;
export type DigipaySettingsOverrides = Pick<
  Partial<StoreSettings>,
  | "digipayClientId"
  | "digipayClientSecret"
  | "digipayUsername"
  | "digipayPassword"
  | "digipaySellerId"
  | "digipaySupplierId"
  | "digipayCategoryId"
>;

let cachedDefault: { key: string; provider: PaymentProvider } | undefined;
let cachedDigipay: { key: string; provider: PaymentProvider } | undefined;

function nonEmpty(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

type DigipayEnvironment = Pick<Env, "DIGIPAY_CLIENT_ID" | "DIGIPAY_CLIENT_SECRET" | "DIGIPAY_USERNAME" | "DIGIPAY_PASSWORD">;

export function effectiveOnlinePaymentConfig(
  env: Partial<Pick<Env, "ZARINPAL_MERCHANT_ID" | "ZARINPAL_SANDBOX" | "NODE_ENV" | "ALLOW_FAKE_PAYMENTS">> = loadEnv(),
  settings?: OnlineSettingsOverrides,
) {
  const dbMerchantId = nonEmpty(settings?.onlinePaymentMerchantId);
  const merchantId = dbMerchantId ?? nonEmpty(env.ZARINPAL_MERCHANT_ID);
  const sandbox = dbMerchantId !== undefined
    ? Boolean(settings?.onlinePaymentSandbox)
    : Boolean(settings?.onlinePaymentSandbox || env.ZARINPAL_SANDBOX);
  return {
    merchantId,
    sandbox,
    nodeEnv: env.NODE_ENV ?? "development",
    allowFakePayments: Boolean(env.ALLOW_FAKE_PAYMENTS),
  };
}

export function effectiveDigipayConfig(
  env: Partial<DigipayEnvironment & Pick<Env, "DIGIPAY_SANDBOX" | "DIGIPAY_SELLER_ID" | "DIGIPAY_SUPPLIER_ID" | "DIGIPAY_CATEGORY_ID">> = loadEnv(),
  settings?: DigipaySettingsOverrides,
) {
  return {
    clientId: nonEmpty(settings?.digipayClientId) ?? nonEmpty(env.DIGIPAY_CLIENT_ID),
    clientSecret: nonEmpty(settings?.digipayClientSecret) ?? nonEmpty(env.DIGIPAY_CLIENT_SECRET),
    username: nonEmpty(settings?.digipayUsername) ?? nonEmpty(env.DIGIPAY_USERNAME),
    password: nonEmpty(settings?.digipayPassword) ?? nonEmpty(env.DIGIPAY_PASSWORD),
    sellerId: nonEmpty(settings?.digipaySellerId) ?? nonEmpty(env.DIGIPAY_SELLER_ID),
    supplierId: nonEmpty(settings?.digipaySupplierId) ?? nonEmpty(env.DIGIPAY_SUPPLIER_ID),
    categoryId: nonEmpty(settings?.digipayCategoryId) ?? nonEmpty(env.DIGIPAY_CATEGORY_ID),
    sandbox: Boolean(env.DIGIPAY_SANDBOX),
  };
}

export function isDigipayConfigured(
  env: DigipayEnvironment = loadEnv(),
  settings?: DigipaySettingsOverrides,
): boolean {
  const cfg = effectiveDigipayConfig(env, settings);
  return Boolean(cfg.clientId && cfg.clientSecret && cfg.username && cfg.password);
}

export function digipaySupportsInstallments(
  env: DigipayEnvironment & Partial<Pick<Env, "DIGIPAY_SELLER_ID" | "DIGIPAY_SUPPLIER_ID" | "DIGIPAY_CATEGORY_ID">> = loadEnv(),
  settings?: DigipaySettingsOverrides,
): boolean {
  const cfg = effectiveDigipayConfig(env, settings);
  return Boolean(
    cfg.clientId && cfg.clientSecret && cfg.username && cfg.password
    && cfg.sellerId && cfg.supplierId && cfg.categoryId,
  );
}

/** Production requires a merchant; disposable previews can explicitly opt into fake payments. */
export function defaultPaymentProvider(siteUrl: string, settings?: OnlineSettingsOverrides): PaymentProvider {
  const env = loadEnv();
  const cfg = effectiveOnlinePaymentConfig(env, settings);
  if (!cfg.merchantId && cfg.nodeEnv === "production" && !cfg.allowFakePayments) {
    throw new DomainError("PAYMENT_FAILED", "online payment is not configured");
  }
  const key = JSON.stringify([siteUrl, cfg.merchantId ?? null, cfg.sandbox, cfg.nodeEnv, cfg.allowFakePayments]);
  if (cachedDefault?.key === key) return cachedDefault.provider;
  const provider: PaymentProvider = cfg.merchantId
    ? new ZarinpalProvider(cfg.merchantId, cfg.sandbox)
    : new FakePaymentProvider(siteUrl);
  cachedDefault = { key, provider };
  return provider;
}

/** DigiPay provider instance initialized with DB store settings falling back to environment variables. */
export function digipayPaymentProvider(_siteUrl: string, settings?: DigipaySettingsOverrides): PaymentProvider {
  const env = loadEnv();
  const cfg = effectiveDigipayConfig(env, settings);
  if (!cfg.clientId || !cfg.clientSecret || !cfg.username || !cfg.password) {
    throw new DigipayError("CONFIGURATION_MISSING", "configuration");
  }
  const key = JSON.stringify([
    cfg.clientId, cfg.clientSecret, cfg.username, cfg.password,
    cfg.sellerId ?? null, cfg.supplierId ?? null, cfg.categoryId ?? null, cfg.sandbox,
  ]);
  if (cachedDigipay?.key === key) return cachedDigipay.provider;
  const provider = new DigipayProvider({
    clientId: cfg.clientId,
    clientSecret: cfg.clientSecret,
    username: cfg.username,
    password: cfg.password,
    sandbox: cfg.sandbox,
    ...(cfg.sellerId && cfg.supplierId && cfg.categoryId ? {
      basket: { sellerId: cfg.sellerId, supplierId: cfg.supplierId, categoryId: cfg.categoryId },
    } : {}),
  });
  cachedDigipay = { key, provider };
  return provider;
}

/** Selects payment provider by name ("digipay", "zarinpal", "fake", etc.). */
export function getPaymentProvider(
  providerName: string,
  siteUrl: string,
  settings?: OnlineSettingsOverrides & DigipaySettingsOverrides,
): PaymentProvider {
  if (providerName === "digipay") {
    return digipayPaymentProvider(siteUrl, settings);
  }
  if (providerName === "fake") {
    const env = loadEnv();
    if (env.NODE_ENV === "production" && !env.ALLOW_FAKE_PAYMENTS) {
      return defaultPaymentProvider(siteUrl, settings);
    }
    return new FakePaymentProvider(siteUrl);
  }
  return defaultPaymentProvider(siteUrl, settings);
}

/** Resolves payment provider using current DB-backed store_settings with env fallback. */
export async function resolvePaymentProvider(providerName: string, siteUrl: string): Promise<PaymentProvider> {
  const { getStoreSettings } = await import("../settings/store-settings");
  const settings = await getStoreSettings();
  return getPaymentProvider(providerName, siteUrl, settings);
}

export function resetPaymentProviderCache(): void {
  cachedDefault = undefined;
  cachedDigipay = undefined;
}
