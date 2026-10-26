CREATE TABLE IF NOT EXISTS "bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_name" varchar(160) NOT NULL,
	"account_holder" varchar(160) NOT NULL,
	"card_number" varchar(64) NOT NULL,
	"iban" varchar(64),
	"instructions" text,
	"is_active" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "bank_accounts_active_card_shape" CHECK (NOT "bank_accounts"."is_active" OR "bank_accounts"."card_number" ~ '^[0-9]{16}$')
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "bank_account_snapshot" jsonb;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "bank_accounts_active_sort_idx" ON "bank_accounts" USING btree ("is_active","sort_order");
--> statement-breakpoint
-- Preserve the previously displayed recipient for correction in admin only.
-- Its card checksum and IBAN are invalid, so it must never be enabled by setup.
-- Existing merchant-entered records, including deleted or disabled rows, win.
INSERT INTO "bank_accounts" ("bank_name", "account_holder", "card_number", "iban", "instructions", "is_active", "sort_order")
SELECT 'بانک ملی ایران', 'برنج اصیل از دست (آقای اصلانی)',
  '6037997950112233', 'IR7201700000001088223344',
  'اطلاعات قبلی سایت نیاز به اصلاح دارد. شماره کارت و شبای واقعی فروشنده را ثبت کنید و سپس حساب را فعال کنید.',
  false, 0
WHERE NOT EXISTS (SELECT 1 FROM "bank_accounts");
