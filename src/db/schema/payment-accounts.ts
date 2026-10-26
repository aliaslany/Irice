import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

/** Public recipient details for offline transfers, never gateway credentials. */
export const bankAccounts = pgTable("bank_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  bankName: varchar("bank_name", { length: 160 }).notNull(),
  accountHolder: varchar("account_holder", { length: 160 }).notNull(),
  cardNumber: varchar("card_number", { length: 64 }).notNull(),
  iban: varchar("iban", { length: 64 }),
  instructions: text("instructions"),
  isActive: boolean("is_active").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (table) => [
  index("bank_accounts_active_sort_idx").on(table.isActive, table.sortOrder),
  check("bank_accounts_active_card_shape", sql`NOT ${table.isActive} OR ${table.cardNumber} ~ '^[0-9]{16}$'`),
]);

export type BankAccount = typeof bankAccounts.$inferSelect;
export type NewBankAccount = typeof bankAccounts.$inferInsert;
