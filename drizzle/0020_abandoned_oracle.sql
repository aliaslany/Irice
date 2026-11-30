CREATE TABLE IF NOT EXISTS "store_settings" (
	"id" varchar(32) PRIMARY KEY DEFAULT 'default' NOT NULL,
	"online_payment_enabled" boolean DEFAULT true NOT NULL,
	"online_payment_title_fa" varchar(160) DEFAULT 'پرداخت آنلاین شاپرک (درگاه بانکی)' NOT NULL,
	"online_payment_description_fa" text DEFAULT 'پرداخت سریع، امن و آنی با تمامی کارت‌های بانکی عضو شبکه شتاب',
	"online_payment_merchant_id" varchar(128),
	"online_payment_sandbox" boolean DEFAULT false NOT NULL,
	"online_payment_min_amount_rial" bigint DEFAULT 10000,
	"online_payment_max_amount_rial" bigint DEFAULT 2000000000,
	"card_to_card_enabled" boolean DEFAULT true NOT NULL,
	"card_to_card_title_fa" varchar(160) DEFAULT 'کارت‌به‌کارت و ثبت فیش (پرداخت آفلاین)' NOT NULL,
	"card_to_card_description_fa" text DEFAULT 'انتقال وجه کارت‌به‌کارت یا پایا و ثبت شماره پیگیری و تصویر فیش واریز',
	"card_to_card_reservation_hours" integer DEFAULT 4 NOT NULL,
	"card_to_card_min_amount_rial" bigint DEFAULT 10000,
	"card_to_card_max_amount_rial" bigint,
	"installments_enabled" boolean DEFAULT false NOT NULL,
	"installments_title_fa" varchar(160) DEFAULT 'پرداخت با دیجی‌پی (اقساطی و اعتباری)' NOT NULL,
	"installments_description_fa" text DEFAULT 'پرداخت اقساطی در ۴ قسط بدون سود و بدون ضامن با دیجی‌پی، یا پرداخت از کیف پول',
	"installments_provider" varchar(32) DEFAULT 'digipay' NOT NULL,
	"installments_min_amount_rial" bigint DEFAULT 50000000,
	"installments_max_amount_rial" bigint DEFAULT 500000000,
	"digipay_client_id" varchar(128),
	"digipay_client_secret" varchar(256),
	"digipay_username" varchar(128),
	"digipay_password" varchar(128),
	"digipay_seller_id" varchar(128),
	"digipay_supplier_id" varchar(128),
	"digipay_category_id" varchar(128),
	"telegram_notify_enabled" boolean DEFAULT false NOT NULL,
	"telegram_bot_token" varchar(128),
	"telegram_chat_id" varchar(64),
	"telegram_notify_on_new_order" boolean DEFAULT true NOT NULL,
	"telegram_notify_on_paid" boolean DEFAULT true NOT NULL,
	"telegram_notify_on_receipt_uploaded" boolean DEFAULT true NOT NULL,
	"telegram_notify_on_return_request" boolean DEFAULT true NOT NULL,
	"telegram_new_order_template" text DEFAULT '🌾 *سفارش جدید در از دست*

📦 *شماره سفارش:* `{orderNumber}`
👤 *نام مشتری:* {customerName}
📱 *شماره موبایل:* `{mobile}`
💰 *مبلغ کل:* {totalAmount} تومان
💳 *روش پرداخت:* {paymentMethod}
🚚 *شیوه ارسال:* {shippingMethod}
📍 *مقصد:* {destination}
🛍 *اقلام سفارش:*
{itemsSummary}

⏰ *زمان ثبت:* {date}',
	"telegram_paid_template" text DEFAULT '✅ *پرداخت سفارش تأیید شد*

📦 *شماره سفارش:* `{orderNumber}`
👤 *مشتری:* {customerName}
💳 *شناسه مرجع تراکنش:* `{refId}`
💰 *مبلغ:* {totalAmount} تومان
⏰ *زمان پرداخت:* {date}',
	"telegram_receipt_template" text DEFAULT '📄 *فیش واریزی جدید دریافت شد*

📦 *شماره سفارش:* `{orderNumber}`
👤 *مشتری:* {customerName}
🔢 *کد پیگیری فیش:* `{trackingCode}`
💳 *۴ رقم آخر کارت:* `{cardLastFour}`
💰 *مبلغ واریزی:* {totalAmount} تومان
📝 *توضیحات مشتری:* {receiptNote}
⏰ *زمان:* {date}',
	"telegram_return_template" text DEFAULT '⚠️ *درخواست مرجوعی کالا ثبت شد*

📦 *شماره سفارش:* `{orderNumber}`
👤 *مشتری:* {customerName}
📱 *موبایل:* `{mobile}`
📝 *علت مرجوعی:* {reason}
⏰ *زمان:* {date}',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

INSERT INTO "store_settings" ("id") VALUES ('default') ON CONFLICT ("id") DO NOTHING;
