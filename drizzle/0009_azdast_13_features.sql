-- 1. گسترش انوم چرخه کشت (ویژگی ۴)
ALTER TYPE "public"."crop_cycle" ADD VALUE IF NOT EXISTS 'single';
ALTER TYPE "public"."crop_cycle" ADD VALUE IF NOT EXISTS 'days_120';

-- 2. گسترش انوم نوع دانه (ویژگی ۹)
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'nim_daneh';
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'laasheh';
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'sar_laasheh';
ALTER TYPE "public"."grain_type" ADD VALUE IF NOT EXISTS 'makhloot';

-- 3. تعریف انوم‌های جدید
DO $$ BEGIN
  CREATE TYPE "public"."media_type" AS ENUM('image', 'video');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "public"."discount_type" AS ENUM('percentage', 'fixed_toman');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "public"."delivery_method" AS ENUM('shipping', 'pickup');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 4. جدول چندرسانه‌ای محموله (ویژگی ۱)
CREATE TABLE IF NOT EXISTS "lot_media" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lot_id" uuid NOT NULL REFERENCES "lots"("id") ON DELETE CASCADE,
  "media_type" "media_type" NOT NULL DEFAULT 'image',
  "url" text NOT NULL,
  "thumbnail_url" text,
  "title_fa" varchar(128),
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "lot_media_lot_id_sort_idx" ON "lot_media" ("lot_id", "sort_order");

-- 5. جدول گالری صفحه اصلی (ویژگی ۳)
CREATE TABLE IF NOT EXISTS "home_gallery" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "title_fa" varchar(160) NOT NULL,
  "media_type" "media_type" NOT NULL DEFAULT 'image',
  "media_url" text NOT NULL,
  "thumbnail_url" text,
  "description_fa" text,
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_published" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "home_gallery_published_sort_idx" ON "home_gallery" ("is_published", "sort_order");

-- 6. جدول انواع وزن‌ها و بسته‌بندی‌ها (ویژگی ۵)
CREATE TABLE IF NOT EXISTS "packaging_options" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name_fa" varchar(128) NOT NULL,
  "weight_g" integer NOT NULL UNIQUE,
  "bag_material_fa" varchar(128) NOT NULL DEFAULT 'کیسه متقال سنتی',
  "default_packaging_fee_rial" bigint NOT NULL DEFAULT 0,
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

-- درج وزن‌های استاندارد اولیه
INSERT INTO "packaging_options" ("name_fa", "weight_g", "bag_material_fa", "default_packaging_fee_rial", "sort_order", "is_active")
VALUES
  ('بسته نمونه ۳۵۰ گرمی', 350, 'پاکت کرافت زیپ‌کیپ', 150000, 1, true),
  ('کیسه متقال ۱ کیلویی', 1000, 'کیسه متقال سنتی تنفس‌پذیر', 250000, 2, true),
  ('کیسه متقال ۵ کیلویی', 5000, 'کیسه متقال سنتی زیپ‌دار', 450000, 3, true),
  ('کیسه متقال سنتی ۱۰ کیلویی', 10000, 'کیسه متقال سنتی ضخیم', 650000, 4, true),
  ('کیسه متقال خانوادگی ۲۰ کیلویی', 20000, 'کیسه متقال سنتی دوخت دوبل', 950000, 5, true)
ON CONFLICT ("weight_g") DO NOTHING;

-- 7. جدول نشان‌ها و نوشته‌های حاشیه صفحه محموله و محصول (ویژگی ۷)
CREATE TABLE IF NOT EXISTS "product_badges" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "title_fa" varchar(128) NOT NULL,
  "subtitle_fa" varchar(256) NOT NULL,
  "icon_emoji" varchar(16) NOT NULL DEFAULT '🌾',
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

INSERT INTO "product_badges" ("title_fa", "subtitle_fa", "icon_emoji", "sort_order", "is_active")
VALUES
  ('کیسه متقال سنتی', 'محافظ عطر و رطوبت طبیعی برنج بدون تعریق دانه', '📦', 1, true),
  ('ضمانت ۱۰ روزه پخت', 'امکان مرجوعی بی‌قید و شرط در صورت عدم رضایت از عطر و ری', '🛡️', 2, true),
  ('۱۰۰٪ یکدست و خالص', 'تضمین عدم اختلاط با ارقام پرمحصول یا برنج کهنه و خارجی', '✨', 3, true),
  ('رهگیری مستقیم تا شالیکار', 'شناسنامه شفاف مزرعه، تاریخ تبدیل و شالیکوبی', '🌱', 4, true);

-- 8. جدول کدهای تخفیف (ویژگی ۱۱)
CREATE TABLE IF NOT EXISTS "coupons" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(64) NOT NULL UNIQUE,
  "discount_type" "discount_type" NOT NULL DEFAULT 'percentage',
  "discount_value" integer NOT NULL,
  "max_discount_toman" integer,
  "min_order_toman" integer NOT NULL DEFAULT 0,
  "usage_limit" integer,
  "usage_count" integer NOT NULL DEFAULT 0,
  "expires_at" timestamp with time zone,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "coupons_code_idx" ON "coupons" ("code");

-- 9. جدول مراکز تحویل حضوری (ویژگی ۱۲)
CREATE TABLE IF NOT EXISTS "pickup_locations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "title_fa" varchar(160) NOT NULL,
  "address_fa" text NOT NULL,
  "city" varchar(64) NOT NULL,
  "province" varchar(64) NOT NULL,
  "phone" varchar(32) NOT NULL,
  "operating_hours_fa" varchar(160) NOT NULL,
  "map_url" text,
  "is_active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

INSERT INTO "pickup_locations" ("title_fa", "address_fa", "city", "province", "phone", "operating_hours_fa", "map_url", "is_active", "sort_order")
VALUES
  ('انبار مرکزی فریدونکنار (تحویل مستقیم از شالیکوبی)', 'مازندران، فریدونکنار، جاده آمل، جنب شالیکوبی نمونه از دست', 'فریدونکنار', 'مازندران', '09917540350', 'همه‌روزه از ساعت ۸ صبح تا ۶ عصر', 'https://maps.google.com/?q=36.6864,52.5225', true, 1),
  ('دفتر تحویل حضوری تهران', 'تهران، میدان ولیعصر، خیابان زرتشت غربی، پلاک ۴۲، واحد ۱', 'تهران', 'تهران', '09922434338', 'شنبه تا چهارشنبه ۹ صبح تا ۵ عصر (پنجشنبه‌ها تا ساعت ۱۳)', 'https://maps.google.com/?q=35.7152,51.4043', true, 2);

-- 10. افزودن فیلدهای کد تخفیف و تحویل حضوری به جدول سفارش‌ها (سازگار با Checkout و زرین‌پال)
ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "coupon_id" uuid REFERENCES "coupons"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "coupon_code" varchar(64),
  ADD COLUMN IF NOT EXISTS "discount_rial" bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "delivery_method" "delivery_method" NOT NULL DEFAULT 'shipping',
  ADD COLUMN IF NOT EXISTS "pickup_location_id" uuid REFERENCES "pickup_locations"("id") ON DELETE SET NULL;
