import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { storeSettings, type StoreSettings } from "../../db/schema/settings";
import { loadEnv } from "../../globals/config";

let cachedSettings: StoreSettings | null = null;
let cacheExpiresAt = 0;
const CACHE_TTL_MS = 15_000; // 15 seconds

export function invalidateSettingsCache(): void {
  cachedSettings = null;
  cacheExpiresAt = 0;
}

function nonEmpty(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const now = Date.now();
  if (process.env.NODE_ENV !== "test" && cachedSettings && now < cacheExpiresAt) {
    return cachedSettings;
  }

  try {
    const [row] = await db.select().from(storeSettings).where(eq(storeSettings.id, "default")).limit(1);
    if (row) {
      cachedSettings = row;
      cacheExpiresAt = now + CACHE_TTL_MS;
      return row;
    }

    // Insert default row if not present
    const [inserted] = await db
      .insert(storeSettings)
      .values({ id: "default" })
      .onConflictDoNothing()
      .returning();

    if (inserted) {
      cachedSettings = inserted;
      cacheExpiresAt = now + CACHE_TTL_MS;
      return inserted;
    }

    // If onConflictDoNothing returned empty, fetch again
    const [existing] = await db.select().from(storeSettings).where(eq(storeSettings.id, "default")).limit(1);
    if (existing) {
      cachedSettings = existing;
      cacheExpiresAt = now + CACHE_TTL_MS;
      return existing;
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn("Could not load store_settings from DB, using defaults:", error);
  }

  const env = loadEnv();
  // Safe fallback object matching StoreSettings shape
  return {
    id: "default",
    onlinePaymentEnabled: true,
    onlinePaymentTitleFa: "پرداخت آنلاین شاپرک (درگاه بانکی)",
    onlinePaymentDescriptionFa: "پرداخت سریع، امن و آنی با تمامی کارت‌های بانکی عضو شبکه شتاب",
    onlinePaymentMerchantId: env.ZARINPAL_MERCHANT_ID ?? null,
    onlinePaymentSandbox: env.ZARINPAL_SANDBOX,
    onlinePaymentMinAmountRial: 10000,
    onlinePaymentMaxAmountRial: 2000000000,

    cardToCardEnabled: true,
    cardToCardTitleFa: "کارت‌به‌کارت و ثبت فیش (پرداخت آفلاین)",
    cardToCardDescriptionFa: "انتقال وجه کارت‌به‌کارت یا پایا و ثبت شماره پیگیری و تصویر فیش واریز",
    cardToCardReservationHours: 4,
    cardToCardMinAmountRial: 10000,
    cardToCardMaxAmountRial: null,

    installmentsEnabled: false,
    installmentsTitleFa: "پرداخت با دیجی‌پی (اقساطی و اعتباری)",
    installmentsDescriptionFa: "پرداخت اقساطی در ۴ قسط بدون سود و بدون ضامن با دیجی‌پی، یا پرداخت از کیف پول",
    installmentsProvider: "digipay",
    installmentsMinAmountRial: 50000000,
    installmentsMaxAmountRial: 500000000,
    digipayClientId: env.DIGIPAY_CLIENT_ID ?? null,
    digipayClientSecret: env.DIGIPAY_CLIENT_SECRET ?? null,
    digipayUsername: env.DIGIPAY_USERNAME ?? null,
    digipayPassword: env.DIGIPAY_PASSWORD ?? null,
    digipaySellerId: env.DIGIPAY_SELLER_ID ?? null,
    digipaySupplierId: env.DIGIPAY_SUPPLIER_ID ?? null,
    digipayCategoryId: env.DIGIPAY_CATEGORY_ID ?? null,

    telegramNotifyEnabled: false,
    telegramBotToken: null,
    telegramChatId: null,
    telegramApiUrl: null,
    telegramNotifyOnNewOrder: true,
    telegramNotifyOnPaid: true,
    telegramNotifyOnReceiptUploaded: true,
    telegramNotifyOnReturnRequest: true,
    telegramNewOrderTemplate:
      "🌾 *سفارش جدید در از دست*\n\n" +
      "📦 *شماره سفارش:* `{orderNumber}`\n" +
      "👤 *نام مشتری:* {customerName}\n" +
      "📱 *شماره موبایل:* `{mobile}`\n" +
      "💰 *مبلغ کل:* {totalAmount} تومان\n" +
      "💳 *روش پرداخت:* {paymentMethod}\n" +
      "🚚 *شیوه ارسال:* {shippingMethod}\n" +
      "📍 *مقصد:* {destination}\n" +
      "🛍 *اقلام سفارش:*\n{itemsSummary}\n\n" +
      "⏰ *زمان ثبت:* {date}",
    telegramPaidTemplate:
      "✅ *پرداخت سفارش تأیید شد*\n\n" +
      "📦 *شماره سفارش:* `{orderNumber}`\n" +
      "👤 *مشتری:* {customerName}\n" +
      "💳 *شناسه مرجع تراکنش:* `{refId}`\n" +
      "💰 *مبلغ:* {totalAmount} تومان\n" +
      "⏰ *زمان پرداخت:* {date}",
    telegramReceiptTemplate:
      "📄 *فیش واریزی جدید دریافت شد*\n\n" +
      "📦 *شماره سفارش:* `{orderNumber}`\n" +
      "👤 *مشتری:* {customerName}\n" +
      "🔢 *کد پیگیری فیش:* `{trackingCode}`\n" +
      "💳 *۴ رقم آخر کارت:* `{cardLastFour}`\n" +
      "💰 *مبلغ واریزی:* {totalAmount} تومان\n" +
      "📝 *توضیحات مشتری:* {receiptNote}\n" +
      "⏰ *زمان:* {date}",
    telegramReturnTemplate:
      "⚠️ *درخواست مرجوعی کالا ثبت شد*\n\n" +
      "📦 *شماره سفارش:* `{orderNumber}`\n" +
      "👤 *مشتری:* {customerName}\n" +
      "📱 *موبایل:* `{mobile}`\n" +
      "📝 *علت مرجوعی:* {reason}\n" +
      "⏰ *زمان:* {date}",

    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export interface StorePaymentSettingsSummary {
  online: {
    enabled: boolean;
    title: string;
    description: string;
    merchantId: string | null;
    sandbox: boolean;
    minAmountRial: number | null;
    maxAmountRial: number | null;
  };
  cardToCard: {
    enabled: boolean;
    title: string;
    description: string;
    reservationHours: number;
    minAmountRial: number | null;
    maxAmountRial: number | null;
  };
  installments: {
    enabled: boolean;
    title: string;
    description: string;
    provider: string;
    minAmountRial: number | null;
    maxAmountRial: number | null;
    isConfigured: boolean;
    supportsInstallments?: boolean;
  };
}

export async function getStorePaymentSettings(): Promise<StorePaymentSettingsSummary> {
  const settings = await getStoreSettings();
  const env = loadEnv();

  const dbMerchantId = nonEmpty(settings.onlinePaymentMerchantId);
  const effectiveMerchantId = dbMerchantId ?? nonEmpty(env.ZARINPAL_MERCHANT_ID) ?? null;
  const effectiveSandbox = dbMerchantId !== undefined
    ? settings.onlinePaymentSandbox
    : (settings.onlinePaymentSandbox || env.ZARINPAL_SANDBOX);

  const effectiveDigipayClientId = nonEmpty(settings.digipayClientId) ?? nonEmpty(env.DIGIPAY_CLIENT_ID);
  const effectiveDigipaySecret = nonEmpty(settings.digipayClientSecret) ?? nonEmpty(env.DIGIPAY_CLIENT_SECRET);
  const effectiveDigipayUser = nonEmpty(settings.digipayUsername) ?? nonEmpty(env.DIGIPAY_USERNAME);
  const effectiveDigipayPass = nonEmpty(settings.digipayPassword) ?? nonEmpty(env.DIGIPAY_PASSWORD);
  const effectiveDigipaySellerId = nonEmpty(settings.digipaySellerId) ?? nonEmpty(env.DIGIPAY_SELLER_ID);
  const effectiveDigipaySupplierId = nonEmpty(settings.digipaySupplierId) ?? nonEmpty(env.DIGIPAY_SUPPLIER_ID);
  const effectiveDigipayCategoryId = nonEmpty(settings.digipayCategoryId) ?? nonEmpty(env.DIGIPAY_CATEGORY_ID);

  const isDigipayConfiguredBool = Boolean(
    effectiveDigipayClientId && effectiveDigipaySecret && effectiveDigipayUser && effectiveDigipayPass,
  );
  const digipaySupportsInstallmentsBool = Boolean(
    isDigipayConfiguredBool && effectiveDigipaySellerId && effectiveDigipaySupplierId && effectiveDigipayCategoryId,
  );

  return {
    online: {
      enabled: settings.onlinePaymentEnabled,
      title: settings.onlinePaymentTitleFa,
      description: settings.onlinePaymentDescriptionFa ?? "",
      merchantId: effectiveMerchantId,
      sandbox: effectiveSandbox,
      minAmountRial: settings.onlinePaymentMinAmountRial,
      maxAmountRial: settings.onlinePaymentMaxAmountRial,
    },
    cardToCard: {
      enabled: settings.cardToCardEnabled,
      title: settings.cardToCardTitleFa,
      description: settings.cardToCardDescriptionFa ?? "",
      reservationHours: settings.cardToCardReservationHours,
      minAmountRial: settings.cardToCardMinAmountRial,
      maxAmountRial: settings.cardToCardMaxAmountRial,
    },
    installments: {
      enabled: settings.installmentsEnabled,
      title: settings.installmentsTitleFa,
      description: settings.installmentsDescriptionFa ?? "",
      provider: settings.installmentsProvider,
      minAmountRial: settings.installmentsMinAmountRial,
      maxAmountRial: settings.installmentsMaxAmountRial,
      isConfigured: isDigipayConfiguredBool,
      supportsInstallments: digipaySupportsInstallmentsBool,
    },
  };
}
