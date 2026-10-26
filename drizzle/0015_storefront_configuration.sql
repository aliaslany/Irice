-- Persist the shipping configuration formerly shown only as runtime defaults.
-- An empty active result is NOT an empty table: intentionally disabled or
-- deleted configuration must remain disabled/deleted.
INSERT INTO "shipping_methods"
  ("code", "title_fa", "subtitle_fa", "badge_fa", "estimated_days", "extra_base_fee_rial", "extra_per_kg_rial", "free_shipping_threshold_rial", "is_freight", "is_active", "sort_order")
SELECT defaults.* FROM (VALUES
  ('post', 'ارسال با پست پیشتاز', 'پوشش تمام نقاط کشور درب منزل، مناسب بسته‌های ۱ تا ۲۰ کیلوگرم.', 'پست سراسری', '۲ تا ۴ روز کاری', 0::bigint, 0::bigint, NULL::bigint, false, true, 1),
  ('tipax', 'ارسال با تیپاکس', 'تحویل سریع‌تر درب منزل با پیامک رهگیری لحظه‌ای و بیمه بار.', 'اکسپرس', '۱ تا ۲ روز کاری', 80000::bigint, 4000::bigint, NULL::bigint, false, true, 2),
  ('courier', 'ارسال با پیک شهری / وانت', 'تحویل مستقیم در تهران و شهرهای تحت پوشش کارخانه در شمال.', 'تحویل همان روز', 'در همان روز کاری', 50000::bigint, 0::bigint, NULL::bigint, false, true, 3),
  ('freight', 'ارسال با باربری بین‌شهری (پس‌کرایه)', 'اقتصادی‌ترین و مطمئن‌ترین روش برای کیسه‌های سنگین (۳۰، ۵۰ و ۱۰۰+ کیلوگرم)؛ تحویل در پایانه باربری شهر مقصد با پرداخت کرایه در محل پایانه.', 'ویژه خرید عمده', '۱ تا ۳ روز کاری', 0::bigint, 0::bigint, NULL::bigint, true, true, 4),
  ('in_person', 'تحویل حضوری', 'دریافت رایگان مستقیم از انبار مرکزی یا کارخانه شالیکوبی با هماهنگی قبلی.', 'رایگان', 'با هماهنگی قبلی', 0::bigint, 0::bigint, NULL::bigint, false, true, 5)
) AS defaults
WHERE NOT EXISTS (SELECT 1 FROM "shipping_methods")
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
INSERT INTO "shipping_zones"
  ("code", "label_fa", "provinces_fa", "base_fee_rial", "per_kg_rial", "is_active", "sort_order")
SELECT defaults.* FROM (VALUES
  ('north', 'شمال کشور (مبدأ)', 'گیلان، مازندران، گلستان', 150000::bigint, 8000::bigint, true, 1),
  ('tehran', 'تهران', 'تهران', 250000::bigint, 12000::bigint, true, 2),
  ('rest_of_country', 'سایر استان‌ها', 'سایر استان‌ها', 350000::bigint, 16000::bigint, true, 3)
) AS defaults
WHERE NOT EXISTS (SELECT 1 FROM "shipping_zones")
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
-- Materialize the current standard pack-creation defaults only if no template
-- has ever been configured. Existing names, fees and activation choices win.
INSERT INTO "packaging_options"
  ("name_fa", "weight_g", "bag_material_fa", "default_packaging_fee_rial", "sort_order", "is_active")
SELECT defaults.* FROM (VALUES
  ('بسته نمونه ۳۵۰ گرمی', 350, 'پاکت کرافت زیپ‌کیپ', 150000::bigint, 1, true),
  ('کیسه ۱ کیلویی', 1000, 'کیسه متقال سنتی', 200000::bigint, 2, true),
  ('کیسه ۵ کیلویی', 5000, 'کیسه متقال سنتی', 350000::bigint, 3, true),
  ('کیسه ۱۰ کیلویی', 10000, 'کیسه متقال سنتی', 450000::bigint, 4, true),
  ('کیسه ۲۰ کیلویی', 20000, 'کیسه متقال سنتی', 600000::bigint, 5, true)
) AS defaults
WHERE NOT EXISTS (SELECT 1 FROM "packaging_options")
ON CONFLICT ("weight_g") DO NOTHING;
--> statement-breakpoint
-- Add only missing per-lot weights. Existing active, inactive and soft-deleted
-- SKUs (including manual prices) are preserved. No stock/order data changes.
-- Numeric arithmetic matches derivePrice (ceil rial) + roundToDisplayStep
-- (ceil to 10,000 rial). Avoid bigint truncation or floating-point rounding.
INSERT INTO "skus" ("lot_id", "pack_size_g", "price_rial", "packaging_fee_rial", "is_active")
SELECT lot."id", pack."weight_g",
  (CEIL((CEIL(lot."price_per_kg_rial"::numeric * pack."weight_g"::numeric / 1000)
    + pack."default_packaging_fee_rial"::numeric) / 10000) * 10000)::bigint,
  pack."default_packaging_fee_rial", true
FROM "lots" AS lot
CROSS JOIN "packaging_options" AS pack
WHERE lot."status" = 'active' AND lot."deleted_at" IS NULL
  AND pack."is_active" = true AND pack."deleted_at" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "skus" AS existing
    WHERE existing."lot_id" = lot."id" AND existing."pack_size_g" = pack."weight_g"
  )
ON CONFLICT ("lot_id", "pack_size_g") DO NOTHING;
--> statement-breakpoint
-- usage_count now means completed payment, not attempts/abandoned checkouts.
-- Preserve legacy settled orders whose older rows did not store paid_at.
UPDATE "coupons" AS coupon
SET "usage_count" = (
  SELECT COUNT(*)::integer
  FROM "orders" AS purchase
  WHERE purchase."coupon_id" = coupon."id"
    AND (purchase."paid_at" IS NOT NULL OR purchase."status" IN ('paid', 'fulfilled', 'returned'))
);
