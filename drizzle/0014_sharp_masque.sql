ALTER TABLE "orders" ADD COLUMN "shipping_method" varchar(32);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_tracking_code" varchar(64);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipped_at" timestamp with time zone;