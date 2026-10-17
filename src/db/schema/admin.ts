import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgEnum, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const adminRoleEnum = pgEnum("admin_role", ["admin", "content", "orders", "finance"]);

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 254 }).notNull().unique(),
  name: varchar("name", { length: 128 }).notNull(),
  passwordHash: varchar("password_hash", { length: 256 }).notNull(),
  role: adminRoleEnum("role").notNull().default("content"),
  isActive: boolean("is_active").notNull().default(true),
  sessionVersion: integer("session_version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (table) => [
  check("admin_users_email_normalized", sql`${table.email} = lower(trim(${table.email}))`),
  check("admin_users_session_version_positive", sql`${table.sessionVersion} > 0`),
]);

export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: uuid("actor_id").references(() => adminUsers.id, { onDelete: "set null" }),
  actorName: varchar("actor_name", { length: 128 }).notNull(),
  action: varchar("action", { length: 64 }).notNull(),
  resource: varchar("resource", { length: 64 }).notNull(),
  recordId: varchar("record_id", { length: 128 }),
  /** Store selected metadata only; never include credential, address or payment payloads. */
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("admin_audit_logs_created_idx").on(table.createdAt),
  index("admin_audit_logs_resource_idx").on(table.resource, table.recordId),
]);

/** Shared by all Next.js processes; failures cannot reset by switching workers. */
export const adminLoginAttempts = pgTable("admin_login_attempts", {
  keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
  failures: integer("failures").notNull().default(0),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull().defaultNow(),
  blockedUntil: timestamp("blocked_until", { withTimezone: true }),
}, (table) => [
  check("admin_login_attempts_failures_nonnegative", sql`${table.failures} >= 0`),
  index("admin_login_attempts_window_idx").on(table.windowStartedAt),
]);
