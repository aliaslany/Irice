ALTER TABLE "customers" ADD COLUMN "avatar_url" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "email" varchar(255);--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "national_code" varchar(10);--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "guide_articles" ADD COLUMN "hero_image_url" text;--> statement-breakpoint
ALTER TABLE "guide_articles" ADD COLUMN "gallery_image_urls" jsonb DEFAULT '[]'::jsonb NOT NULL;