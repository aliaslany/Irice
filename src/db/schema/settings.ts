import { boolean, integer, bigint, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Singleton configuration row for store payment methods, limits, and notifications.
 * The row with id="default" is the active system configuration.
 */
export const storeSettings = pgTable("store_settings", {
  id: varchar("id", { length: 32 }).primaryKey().default("default"),

  // 1. روش پرداخت آنلاین شاپرک (Zarinpal / PSP Gateway)
  onlinePaymentEnabled: boolean("online_payment_enabled").notNull().default(true),
  onlinePaymentTitleFa: varchar("online_payment_title_fa", { length: 160 }).notNull().default("پرداخت آنلاین شاپرک (درگاه بانکی)"),
  onlinePaymentDescriptionFa: text("online_payment_description_fa").default("پرداخت سریع، امن و آنی با تمامی کارت‌های بانکی عضو شبکه شتاب"),
  onlinePaymentMerchantId: varchar("online_payment_merchant_id", { length: 128 }),
  onlinePaymentSandbox: boolean("online_payment_sandbox").notNull().default(false),
  onlinePaymentMinAmountRial: bigint("online_payment_min_amount_rial", { mode: "number" }).default(10000), // 1,000 Toman
  onlinePaymentMaxAmountRial: bigint("online_payment_max_amount_rial", { mode: "number" }).default(2000000000), // 200 Million Toman (2 Billion Rial)

  // 2. روش کارت‌به‌کارت و واریز بانکی (Card to Card & Bank Transfer)
  cardToCardEnabled: boolean("card_to_card_enabled").notNull().default(true),
  cardToCardTitleFa: varchar("card_to_card_title_fa", { length: 160 }).notNull().default("کارت‌به‌کارت و ثبت فیش (پرداخت آفلاین)"),
  cardToCardDescriptionFa: text("card_to_card_description_fa").default("انتقال وجه کارت‌به‌کارت یا پایا و ثبت شماره پیگیری و تصویر فیش واریز"),
  cardToCardReservationHours: integer("card_to_card_reservation_hours").notNull().default(4), // مهلت نگهداری رزرو انبار
  cardToCardMinAmountRial: bigint("card_to_card_min_amount_rial", { mode: "number" }).default(10000),
  cardToCardMaxAmountRial: bigint("card_to_card_max_amount_rial", { mode: "number" }),

  // 3. روش اعتباری و اقساطی (BNPL / Installments - Digipay / SnappPay)
  installmentsEnabled: boolean("installments_enabled").notNull().default(false),
  installmentsTitleFa: varchar("installments_title_fa", { length: 160 }).notNull().default("پرداخت با دیجی‌پی (اقساطی و اعتباری)"),
  installmentsDescriptionFa: text("installments_description_fa").default("پرداخت اقساطی در ۴ قسط بدون سود و بدون ضامن با دیجی‌پی، یا پرداخت از کیف پول"),
  installmentsProvider: varchar("installments_provider", { length: 32 }).notNull().default("digipay"),
  installmentsMinAmountRial: bigint("installments_min_amount_rial", { mode: "number" }).default(50000000), // 5 Million Toman
  installmentsMaxAmountRial: bigint("installments_max_amount_rial", { mode: "number" }).default(500000000), // 50 Million Toman
  digipayClientId: varchar("digipay_client_id", { length: 128 }),
  digipayClientSecret: varchar("digipay_client_secret", { length: 256 }),
  digipayUsername: varchar("digipay_username", { length: 128 }),
  digipayPassword: varchar("digipay_password", { length: 128 }),
  digipaySellerId: varchar("digipay_seller_id", { length: 128 }),
  digipaySupplierId: varchar("digipay_supplier_id", { length: 128 }),
  digipayCategoryId: varchar("digipay_category_id", { length: 128 }),

  // 4. تنظیمات ربات تلگرام و اطلاع‌رسانی سفارش‌ها
  telegramNotifyEnabled: boolean("telegram_notify_enabled").notNull().default(false),
  telegramBotToken: varchar("telegram_bot_token", { length: 128 }),
  telegramChatId: varchar("telegram_chat_id", { length: 64 }),
  telegramApiUrl: varchar("telegram_api_url", { length: 256 }),
  telegramNotifyOnNewOrder: boolean("telegram_notify_on_new_order").notNull().default(true),
  telegramNotifyOnPaid: boolean("telegram_notify_on_paid").notNull().default(true),
  telegramNotifyOnReceiptUploaded: boolean("telegram_notify_on_receipt_uploaded").notNull().default(true),
  telegramNotifyOnReturnRequest: boolean("telegram_notify_on_return_request").notNull().default(true),
  telegramNewOrderTemplate: text("telegram_new_order_template").default(
    "🌾 *سفارش جدید در از دست*\n\n" +
    "📦 *شماره سفارش:* `{orderNumber}`\n" +
    "👤 *نام مشتری:* {customerName}\n" +
    "📱 *شماره موبایل:* `{mobile}`\n" +
    "💰 *مبلغ کل:* {totalAmount} تومان\n" +
    "💳 *روش پرداخت:* {paymentMethod}\n" +
    "🚚 *شیوه ارسال:* {shippingMethod}\n" +
    "📍 *مقصد:* {destination}\n" +
    "🛍 *اقلام سفارش:*\n{itemsSummary}\n\n" +
    "⏰ *زمان ثبت:* {date}"
  ),
  telegramPaidTemplate: text("telegram_paid_template").default(
    "✅ *پرداخت سفارش تأیید شد*\n\n" +
    "📦 *شماره سفارش:* `{orderNumber}`\n" +
    "👤 *مشتری:* {customerName}\n" +
    "💳 *شناسه مرجع تراکنش:* `{refId}`\n" +
    "💰 *مبلغ:* {totalAmount} تومان\n" +
    "⏰ *زمان پرداخت:* {date}"
  ),
  telegramReceiptTemplate: text("telegram_receipt_template").default(
    "📄 *فیش واریزی جدید دریافت شد*\n\n" +
    "📦 *شماره سفارش:* `{orderNumber}`\n" +
    "👤 *مشتری:* {customerName}\n" +
    "🔢 *کد پیگیری فیش:* `{trackingCode}`\n" +
    "💳 *۴ رقم آخر کارت:* `{cardLastFour}`\n" +
    "💰 *مبلغ واریزی:* {totalAmount} تومان\n" +
    "📝 *توضیحات مشتری:* {receiptNote}\n" +
    "⏰ *زمان:* {date}"
  ),
  telegramReturnTemplate: text("telegram_return_template").default(
    "⚠️ *درخواست مرجوعی کالا ثبت شد*\n\n" +
    "📦 *شماره سفارش:* `{orderNumber}`\n" +
    "👤 *مشتری:* {customerName}\n" +
    "📱 *موبایل:* `{mobile}`\n" +
    "📝 *علت مرجوعی:* {reason}\n" +
    "⏰ *زمان:* {date}"
  ),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type StoreSettings = typeof storeSettings.$inferSelect;
export type NewStoreSettings = typeof storeSettings.$inferInsert;
