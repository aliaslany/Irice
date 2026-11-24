CREATE TABLE IF NOT EXISTS "admin_mailboxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid REFERENCES "admin_users"("id") ON DELETE set null,
	"local_part" varchar(64) NOT NULL UNIQUE,
	"address" varchar(254) NOT NULL UNIQUE,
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
	CONSTRAINT "admin_mailboxes_address_lowercase" CHECK ("address" = lower(trim("address"))),
	CONSTRAINT "admin_mailboxes_local_part_lowercase" CHECK ("local_part" = lower(trim("local_part")))
);

CREATE INDEX IF NOT EXISTS "admin_mailboxes_admin_user_idx" ON "admin_mailboxes" ("admin_user_id");

CREATE TABLE IF NOT EXISTS "mail_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mailbox_id" uuid NOT NULL REFERENCES "admin_mailboxes"("id") ON DELETE cascade,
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
	CONSTRAINT "mail_messages_folder_check" CHECK ("folder" IN ('inbox', 'sent', 'trash')),
	CONSTRAINT "mail_messages_direction_check" CHECK ("direction" IN ('inbound', 'outbound'))
);

CREATE INDEX IF NOT EXISTS "mail_messages_mailbox_folder_date_idx" ON "mail_messages" ("mailbox_id", "folder", "message_date");
CREATE UNIQUE INDEX IF NOT EXISTS "mail_messages_mailbox_folder_msgid_uidx" ON "mail_messages" ("mailbox_id", "folder", "message_id") WHERE ("message_id" IS NOT NULL);
