-- Migration: 0010_pickup_and_offline_payments.sql
-- 1. پشتیبانی از روش پرداخت آفلاین کارت به کارت
ALTER TYPE "public"."payment_provider" ADD VALUE IF NOT EXISTS 'card_to_card';

-- 2. افزودن زمان تخمینی پردازش و تحویل به مراکز تحویل حضوری
ALTER TABLE "pickup_locations" 
  ADD COLUMN IF NOT EXISTS "estimated_ready_time_fa" varchar(128) DEFAULT 'تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش' NOT NULL;

-- 3. ایجاد جدول موجودی محموله‌ها در هر مرکز تحویل حضوری
CREATE TABLE IF NOT EXISTS "pickup_location_inventory" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pickup_location_id" uuid NOT NULL REFERENCES "pickup_locations"("id") ON DELETE CASCADE,
  "lot_id" uuid NOT NULL REFERENCES "lots"("id") ON DELETE CASCADE,
  "quantity_on_hand_g" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pickup_location_inventory_location_lot_unique" UNIQUE ("pickup_location_id", "lot_id")
);

CREATE INDEX IF NOT EXISTS "pickup_location_inventory_loc_idx" ON "pickup_location_inventory" ("pickup_location_id");
CREATE INDEX IF NOT EXISTS "pickup_location_inventory_lot_idx" ON "pickup_location_inventory" ("lot_id");

-- 4. ارتقای جدول پرداخت‌ها برای ثبت مشخصات و تصویر فیش واریزی کارت به کارت
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "receipt_image_url" text;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "receipt_tracking_code" varchar(64);
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "receipt_note" text;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "card_last_four" varchar(4);

-- 5. ثبت روش پرداخت در جدول سفارش‌ها
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_method" varchar(32) DEFAULT 'online' NOT NULL;
