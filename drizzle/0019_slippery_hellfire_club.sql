ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "avatar_url" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "email" varchar(255);--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "national_code" varchar(10);--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "bio" text;--> statement-breakpoint
ALTER TABLE "guide_articles" ADD COLUMN IF NOT EXISTS "hero_image_url" text;--> statement-breakpoint
ALTER TABLE "guide_articles" ADD COLUMN IF NOT EXISTS "gallery_image_urls" jsonb DEFAULT '[]'::jsonb NOT NULL;