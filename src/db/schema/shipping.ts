import { bigint, boolean, index, integer, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

/**
 * Shipping methods configurable from the admin console.
 * Allows administrators to toggle methods (post, tipax, courier, freight, in_person),
 * adjust extra base/per-kg fees, change badges, and set free shipping thresholds.
 */
export const shippingMethods = pgTable(
  "shipping_methods",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    titleFa: varchar("title_fa", { length: 160 }).notNull(),
    subtitleFa: text("subtitle_fa").notNull(),
    badgeFa: varchar("badge_fa", { length: 64 }).notNull(),
    estimatedDays: varchar("estimated_days", { length: 64 }).notNull(),
    extraBaseFeeRial: bigint("extra_base_fee_rial", { mode: "number" }).notNull().default(0),
    extraPerKgRial: bigint("extra_per_kg_rial", { mode: "number" }).notNull().default(0),
    freeShippingThresholdRial: bigint("free_shipping_threshold_rial", { mode: "number" }),
    isFreight: boolean("is_freight").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("shipping_methods_active_sort_idx").on(table.isActive, table.sortOrder),
    index("shipping_methods_code_idx").on(table.code),
  ],
);

export type ShippingMethodRow = typeof shippingMethods.$inferSelect;
export type NewShippingMethodRow = typeof shippingMethods.$inferInsert;

/**
 * Geographic shipping zones and base/per-kg rates configurable from the admin console.
 * (e.g. north, tehran, rest_of_country).
 */
export const shippingZones = pgTable(
  "shipping_zones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    labelFa: varchar("label_fa", { length: 160 }).notNull(),
    provincesFa: text("provinces_fa").notNull(),
    baseFeeRial: bigint("base_fee_rial", { mode: "number" }).notNull().default(0),
    perKgRial: bigint("per_kg_rial", { mode: "number" }).notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("shipping_zones_active_sort_idx").on(table.isActive, table.sortOrder),
    index("shipping_zones_code_idx").on(table.code),
  ],
);

export type ShippingZoneRow = typeof shippingZones.$inferSelect;
export type NewShippingZoneRow = typeof shippingZones.$inferInsert;
