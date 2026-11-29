CREATE TABLE IF NOT EXISTS "wholesale_inquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"variety_name" text NOT NULL,
	"variety_slug" text,
	"weight_kg" integer NOT NULL,
	"contact_name" text NOT NULL,
	"mobile" text NOT NULL,
	"city" text,
	"notes" text,
	"status" text DEFAULT 'new' NOT NULL,
	"admin_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "wholesale_inquiries_weight_min" CHECK ("weight_kg" >= 100),
	CONSTRAINT "wholesale_inquiries_status_check" CHECK ("status" IN ('new', 'contacted', 'quoted', 'closed'))
);

CREATE INDEX IF NOT EXISTS "wholesale_inquiries_status_created_idx" ON "wholesale_inquiries" ("status", "created_at");
