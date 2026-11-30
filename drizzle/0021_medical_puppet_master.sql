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
	CONSTRAINT "wholesale_inquiries_weight_min" CHECK ("wholesale_inquiries"."weight_kg" >= 100),
	CONSTRAINT "wholesale_inquiries_status_check" CHECK ("wholesale_inquiries"."status" IN ('new', 'contacted', 'quoted', 'closed'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_mailboxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid,
	"local_part" varchar(64) NOT NULL,
	"address" varchar(254) NOT NULL,
	"display_name" varchar(128) NOT NULL,
	"password_crypt" varchar(256) NOT NULL,
	"encrypted_app_password" text NOT NULL,
	"imap_host" varchar(254),
	"imap_port" integer,
	"imap_secure" boolean,
	"smtp_host" varchar(254),
	"smtp_port" integer,
	"smtp_secure" boolean,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_synced_at" timestamp with time zone,
	"last_sync_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_mailboxes_local_part_unique" UNIQUE("local_part"),
	CONSTRAINT "admin_mailboxes_address_unique" UNIQUE("address"),
	CONSTRAINT "admin_mailboxes_address_lowercase" CHECK ("admin_mailboxes"."address" = lower(trim("admin_mailboxes"."address"))),
	CONSTRAINT "admin_mailboxes_local_part_lowercase" CHECK ("admin_mailboxes"."local_part" = lower(trim("admin_mailboxes"."local_part")))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mail_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mailbox_id" uuid NOT NULL,
	"folder" varchar(16) DEFAULT 'inbox' NOT NULL,
	"direction" varchar(16) DEFAULT 'inbound' NOT NULL,
	"message_id" varchar(512),
	"imap_uid" integer,
	"from_address" varchar(254) NOT NULL,
	"from_name" varchar(128),
	"to_addresses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cc_addresses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"subject" varchar(500) DEFAULT '(بدون موضوع)' NOT NULL,
	"snippet" varchar(300) DEFAULT '' NOT NULL,
	"text_body" text DEFAULT '' NOT NULL,
	"html_body" text,
	"attachments_meta" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"in_reply_to" varchar(512),
	"is_read" boolean DEFAULT false NOT NULL,
	"is_starred" boolean DEFAULT false NOT NULL,
	"delivery_status" varchar(32) DEFAULT 'received' NOT NULL,
	"delivery_error" text,
	"message_date" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mail_messages_folder_check" CHECK ("mail_messages"."folder" IN ('inbox', 'sent', 'trash')),
	CONSTRAINT "mail_messages_direction_check" CHECK ("mail_messages"."direction" IN ('inbound', 'outbound'))
);
--> statement-breakpoint
ALTER TABLE "store_settings" ADD COLUMN IF NOT EXISTS "telegram_api_url" varchar(256);--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "admin_mailboxes" ADD CONSTRAINT "admin_mailboxes_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_mailbox_id_admin_mailboxes_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "public"."admin_mailboxes"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wholesale_inquiries_status_created_idx" ON "wholesale_inquiries" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_mailboxes_admin_user_idx" ON "admin_mailboxes" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mail_messages_mailbox_folder_date_idx" ON "mail_messages" USING btree ("mailbox_id","folder","message_date");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mail_messages_mailbox_folder_msgid_uidx" ON "mail_messages" USING btree ("mailbox_id","folder","message_id") WHERE "mail_messages"."message_id" is not null;