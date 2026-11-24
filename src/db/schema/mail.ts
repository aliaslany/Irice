import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { adminUsers } from "./admin";

export interface MailAttachmentMeta {
  filename: string;
  contentType: string;
  size: number;
}

/**
 * Corporate @azdast.ir mailboxes for administrators and shared company aliases
 * (e.g. info@azdast.ir, support@azdast.ir, sales@azdast.ir).
 *
 * `passwordCrypt` uses Dovecot-compatible {SSHA256} hashes so Postfix & Dovecot
 * can authenticate external IMAP/POP3/SMTP clients directly against this table,
 * while `encryptedAppPassword` lets authenticated admins use the webmail UI.
 */
export const adminMailboxes = pgTable(
  "admin_mailboxes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminUserId: uuid("admin_user_id").references(() => adminUsers.id, { onDelete: "set null" }),
    localPart: varchar("local_part", { length: 64 }).notNull().unique(),
    address: varchar("address", { length: 254 }).notNull().unique(),
    displayName: varchar("display_name", { length: 128 }).notNull(),
    passwordCrypt: varchar("password_crypt", { length: 256 }).notNull(),
    encryptedAppPassword: text("encrypted_app_password").notNull(),
    imapHost: varchar("imap_host", { length: 254 }),
    imapPort: integer("imap_port"),
    imapSecure: boolean("imap_secure"),
    smtpHost: varchar("smtp_host", { length: 254 }),
    smtpPort: integer("smtp_port"),
    smtpSecure: boolean("smtp_secure"),
    isActive: boolean("is_active").notNull().default(true),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    lastSyncError: text("last_sync_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("admin_mailboxes_address_lowercase", sql`${table.address} = lower(trim(${table.address}))`),
    check("admin_mailboxes_local_part_lowercase", sql`${table.localPart} = lower(trim(${table.localPart}))`),
    index("admin_mailboxes_admin_user_idx").on(table.adminUserId),
  ],
);

/**
 * Inbound and outbound corporate email messages stored/synced per mailbox.
 */
export const mailMessages = pgTable(
  "mail_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    mailboxId: uuid("mailbox_id")
      .notNull()
      .references(() => adminMailboxes.id, { onDelete: "cascade" }),
    folder: varchar("folder", { length: 16 }).notNull().default("inbox"),
    direction: varchar("direction", { length: 16 }).notNull().default("inbound"),
    messageId: varchar("message_id", { length: 512 }),
    imapUid: integer("imap_uid"),
    fromAddress: varchar("from_address", { length: 254 }).notNull(),
    fromName: varchar("from_name", { length: 128 }),
    toAddresses: jsonb("to_addresses").$type<string[]>().notNull().default([]),
    ccAddresses: jsonb("cc_addresses").$type<string[]>().notNull().default([]),
    subject: varchar("subject", { length: 500 }).notNull().default("(بدون موضوع)"),
    snippet: varchar("snippet", { length: 300 }).notNull().default(""),
    textBody: text("text_body").notNull().default(""),
    htmlBody: text("html_body"),
    attachmentsMeta: jsonb("attachments_meta").$type<MailAttachmentMeta[]>().notNull().default([]),
    inReplyTo: varchar("in_reply_to", { length: 512 }),
    isRead: boolean("is_read").notNull().default(false),
    isStarred: boolean("is_starred").notNull().default(false),
    deliveryStatus: varchar("delivery_status", { length: 32 }).notNull().default("received"),
    deliveryError: text("delivery_error"),
    messageDate: timestamp("message_date", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("mail_messages_folder_check", sql`${table.folder} IN ('inbox', 'sent', 'trash')`),
    check("mail_messages_direction_check", sql`${table.direction} IN ('inbound', 'outbound')`),
    index("mail_messages_mailbox_folder_date_idx").on(table.mailboxId, table.folder, table.messageDate),
    uniqueIndex("mail_messages_mailbox_folder_msgid_uidx")
      .on(table.mailboxId, table.folder, table.messageId)
      .where(sql`${table.messageId} is not null`),
  ],
);

export type AdminMailbox = typeof adminMailboxes.$inferSelect;
export type NewAdminMailbox = typeof adminMailboxes.$inferInsert;
export type MailMessage = typeof mailMessages.$inferSelect;
export type NewMailMessage = typeof mailMessages.$inferInsert;
