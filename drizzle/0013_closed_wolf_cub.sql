CREATE TABLE "shipping_methods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"title_fa" varchar(160) NOT NULL,
	"subtitle_fa" text NOT NULL,
	"badge_fa" varchar(64) NOT NULL,
	"estimated_days" varchar(64) NOT NULL,
	"extra_base_fee_rial" bigint DEFAULT 0 NOT NULL,
	"extra_per_kg_rial" bigint DEFAULT 0 NOT NULL,
	"free_shipping_threshold_rial" bigint,
	"is_freight" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "shipping_methods_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "shipping_zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"label_fa" varchar(160) NOT NULL,
	"provinces_fa" text NOT NULL,
	"base_fee_rial" bigint DEFAULT 0 NOT NULL,
	"per_kg_rial" bigint DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "shipping_zones_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE INDEX "shipping_methods_active_sort_idx" ON "shipping_methods" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX "shipping_methods_code_idx" ON "shipping_methods" USING btree ("code");--> statement-breakpoint
CREATE INDEX "shipping_zones_active_sort_idx" ON "shipping_zones" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX "shipping_zones_code_idx" ON "shipping_zones" USING btree ("code");