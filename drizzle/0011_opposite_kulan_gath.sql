-- Reconcile generated definitions already introduced by migrations 0009/0010.
-- Applied installations keep their history; fresh installs must not recreate objects.
DO $$ BEGIN
  CREATE TYPE "public"."delivery_method" AS ENUM('shipping', 'pickup');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."discount_type" AS ENUM('percentage', 'fixed_toman');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."media_type" AS ENUM('image', 'video');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
ALTER TYPE "public"."crop_cycle" ADD VALUE IF NOT EXISTS 'single';--> statement-breakpoint
ALTER TYPE "public"."crop_cycle" ADD VALUE IF NOT EXISTS 'days_120';--> statement-breakpoint
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'nim_daneh';--> statement-breakpoint
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'laasheh';--> statement-breakpoint
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'sar_laasheh';--> statement-breakpoint
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'makhloot';--> statement-breakpoint
ALTER TYPE "public"."payment_provider" ADD VALUE IF NOT EXISTS 'card_to_card';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "home_gallery" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title_fa" varchar(160) NOT NULL,
	"media_type" "media_type" DEFAULT 'image' NOT NULL,
	"media_url" text NOT NULL,
	"thumbnail_url" text,
	"description_fa" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "product_badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title_fa" varchar(128) NOT NULL,
	"subtitle_fa" varchar(256) NOT NULL,
	"icon_emoji" varchar(16) DEFAULT '🌾' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"discount_type" "discount_type" DEFAULT 'percentage' NOT NULL,
	"discount_value" integer NOT NULL,
	"max_discount_toman" integer,
	"min_order_toman" integer DEFAULT 0 NOT NULL,
	"usage_limit" integer,
	"usage_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "coupons_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pickup_location_inventory" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pickup_location_id" uuid NOT NULL,
	"lot_id" uuid NOT NULL,
	"quantity_on_hand_g" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pickup_location_inventory_location_lot_unique" UNIQUE("pickup_location_id","lot_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pickup_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title_fa" varchar(160) NOT NULL,
	"address_fa" text NOT NULL,
	"city" varchar(64) NOT NULL,
	"province" varchar(64) NOT NULL,
	"phone" varchar(32) NOT NULL,
	"operating_hours_fa" varchar(160) NOT NULL,
	"estimated_ready_time_fa" varchar(128) DEFAULT 'تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش' NOT NULL,
	"map_url" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lot_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lot_id" uuid NOT NULL,
	"media_type" "media_type" DEFAULT 'image' NOT NULL,
	"url" text NOT NULL,
	"thumbnail_url" text,
	"title_fa" varchar(128),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "packaging_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name_fa" varchar(128) NOT NULL,
	"weight_g" integer NOT NULL,
	"bag_material_fa" varchar(128) DEFAULT 'کیسه متقال سنتی' NOT NULL,
	"default_packaging_fee_rial" bigint DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "packaging_options_weight_g_unique" UNIQUE("weight_g")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "guide_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"category" text NOT NULL,
	"content" text,
	"sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"related_slugs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "guide_articles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "fake_payment_outcomes" ALTER COLUMN "authority" SET DATA TYPE varchar(128);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "coupon_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "coupon_code" varchar(64);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "delivery_method" "delivery_method" DEFAULT 'shipping' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "pickup_location_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_method" varchar(32) DEFAULT 'online' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "receipt_image_url" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "receipt_tracking_code" varchar(64);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "receipt_note" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "card_last_four" varchar(4);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "pickup_location_inventory" ADD CONSTRAINT "pickup_location_inventory_pickup_location_id_pickup_locations_id_fk" FOREIGN KEY ("pickup_location_id") REFERENCES "public"."pickup_locations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "pickup_location_inventory" ADD CONSTRAINT "pickup_location_inventory_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "lot_media" ADD CONSTRAINT "lot_media_lot_id_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."lots"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "home_gallery_published_sort_idx" ON "home_gallery" USING btree ("is_published","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_badges_active_sort_idx" ON "product_badges" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "coupons_code_idx" ON "coupons" USING btree ("code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pickup_location_inventory_loc_idx" ON "pickup_location_inventory" USING btree ("pickup_location_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pickup_location_inventory_lot_idx" ON "pickup_location_inventory" USING btree ("lot_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pickup_locations_active_sort_idx" ON "pickup_locations" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lot_media_lot_id_sort_idx" ON "lot_media" USING btree ("lot_id","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "packaging_options_active_sort_idx" ON "packaging_options" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "guide_articles_slug_idx" ON "guide_articles" USING btree ("slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "guide_articles_published_idx" ON "guide_articles" USING btree ("is_published","sort_order");--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_pickup_location_id_pickup_locations_id_fk" FOREIGN KEY ("pickup_location_id") REFERENCES "public"."pickup_locations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;