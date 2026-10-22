import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { lots, skus, varieties } from "./catalog";
import { addresses, customers } from "./identity";
import {
  deliveryMethodEnum,
  discountTypeEnum,
  orderStatusEnum,
  paymentProviderEnum,
  paymentStatusEnum,
} from "./enums";

/**
 * A cart is identified by an opaque cookie token, not a login — carrying
 * groceries around before you've proven who you are is the normal case.
 * `customerId` is attached once the shopper verifies an OTP at checkout, so
 * the same cart survives the login step instead of being rebuilt.
 */
export const carts = pgTable(
  "carts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cartToken: varchar("cart_token", { length: 64 }).notNull().unique(),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("carts_customer_idx").on(table.customerId)],
);

/**
 * A cart line is a Variety + pack size, NOT a Sku or a Lot.
 *
 * This is the same rule docs/ARCHITECTURE.md gives for subscriptions: the lot
 * behind "10kg of Tarom Hashemi" can and will change between the moment it's
 * added to a cart and the moment checkout runs, so the cart must not pin one.
 * FEFO allocation happens once, at checkout, against current stock.
 */
export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    varietyId: uuid("variety_id")
      .notNull()
      .references(() => varieties.id, { onDelete: "restrict" }),
    packSizeG: integer("pack_size_g").notNull(),
    /** Number of packs of this size, not grams. */
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("cart_items_cart_variety_pack_unique").on(table.cartId, table.varietyId, table.packSizeG),
    check("cart_items_quantity_positive", sql`${table.quantity} > 0`),
  ],
);

/**
 * Coupon codes for percentage or fixed Toman discounts.
 */
export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 64 }).notNull().unique(),
    discountType: discountTypeEnum("discount_type").notNull().default("percentage"),
    discountValue: integer("discount_value").notNull(),
    maxDiscountToman: integer("max_discount_toman"),
    minOrderToman: integer("min_order_toman").notNull().default(0),
    usageLimit: integer("usage_limit"),
    usageCount: integer("usage_count").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("coupons_code_idx").on(table.code)],
);

/**
 * In-person pickup locations for direct collection.
 */
export const pickupLocations = pgTable(
  "pickup_locations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    titleFa: varchar("title_fa", { length: 160 }).notNull(),
    addressFa: text("address_fa").notNull(),
    city: varchar("city", { length: 64 }).notNull(),
    province: varchar("province", { length: 64 }).notNull(),
    phone: varchar("phone", { length: 32 }).notNull(),
    operatingHoursFa: varchar("operating_hours_fa", { length: 160 }).notNull(),
    estimatedReadyTimeFa: varchar("estimated_ready_time_fa", { length: 128 }).notNull().default("تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش"),
    mapUrl: text("map_url"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("pickup_locations_active_sort_idx").on(table.isActive, table.sortOrder)],
);

/**
 * Inventory of lots at each in-person pickup location.
 * Default is 0 for every lot.
 */
export const pickupLocationInventory = pgTable(
  "pickup_location_inventory",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pickupLocationId: uuid("pickup_location_id")
      .notNull()
      .references(() => pickupLocations.id, { onDelete: "cascade" }),
    lotId: uuid("lot_id")
      .notNull()
      .references(() => lots.id, { onDelete: "cascade" }),
    quantityOnHandG: integer("quantity_on_hand_g").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("pickup_location_inventory_location_lot_unique").on(table.pickupLocationId, table.lotId),
    index("pickup_location_inventory_loc_idx").on(table.pickupLocationId),
    index("pickup_location_inventory_lot_idx").on(table.lotId),
  ],
);

/**
 * An order and its money are both frozen at checkout. Every rial and gram on
 * this table is a snapshot; nothing here is ever recomputed by joining back
 * to the current lot price, because a price change six months from now must
 * never rewrite what a customer was actually charged.
 */
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Short human-facing code, e.g. for SMS and support calls: IR-4F82K1. */
    orderNumber: varchar("order_number", { length: 16 }).notNull().unique(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    addressId: uuid("address_id").references(() => addresses.id, { onDelete: "set null" }),

    // Shipping address is copied onto the order at checkout, not just
    // referenced — an address the customer later edits or deletes must not
    // change where an already-placed order says it shipped.
    shipRecipientName: varchar("ship_recipient_name", { length: 128 }).notNull(),
    shipRecipientMobile: varchar("ship_recipient_mobile", { length: 11 }).notNull(),
    shipProvince: varchar("ship_province", { length: 64 }).notNull(),
    shipCity: varchar("ship_city", { length: 64 }).notNull(),
    shipLine1: text("ship_line1").notNull(),
    shipPostalCode: varchar("ship_postal_code", { length: 10 }),

    couponId: uuid("coupon_id").references(() => coupons.id, { onDelete: "set null" }),
    couponCode: varchar("coupon_code", { length: 64 }),
    deliveryMethod: deliveryMethodEnum("delivery_method").notNull().default("shipping"),
    pickupLocationId: uuid("pickup_location_id").references(() => pickupLocations.id, {
      onDelete: "set null",
    }),
    paymentMethod: varchar("payment_method", { length: 32 }).notNull().default("online"),
    /** Selected shipping method code (e.g. post, tipax, courier, freight, in_person). */
    shippingMethod: varchar("shipping_method", { length: 32 }),
    /** Consignment tracking number (e.g. 24-digit postal tracking code or Tipax parcel ID). */
    shippingTrackingCode: varchar("shipping_tracking_code", { length: 64 }),
    /** Timestamp when the consignment was dispatched to the carrier. */
    shippedAt: timestamp("shipped_at", { withTimezone: true }),

    status: orderStatusEnum("status").notNull().default("pending_payment"),

    subtotalRial: bigint("subtotal_rial", { mode: "number" }).notNull(),
    shippingFeeRial: bigint("shipping_fee_rial", { mode: "number" }).notNull(),
    /** Rial value of redeemed loyalty points or applied coupons. */
    discountRial: bigint("discount_rial", { mode: "number" }).notNull().default(0),
    totalRial: bigint("total_rial", { mode: "number" }).notNull(),
    totalWeightG: bigint("total_weight_g", { mode: "number" }).notNull(),

    pointsRedeemed: bigint("points_redeemed", { mode: "number" }).notNull().default(0),
    /** Filled in when the order transitions to `paid`; 0 until then. */
    pointsEarned: bigint("points_earned", { mode: "number" }).notNull().default(0),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /**
     * Set when an operator marks the order fulfilled (see admin/orders). This
     * is a stand-in for a real "delivered" event from a carrier integration,
     * which doesn't exist yet — see docs/ARCHITECTURE.md §7 on shipping. The
     * 10-day return guarantee is legally "10 days after delivery"
     * (docs/MARKET-REVIEW.md), and fulfilment date is the closest fact this
     * system actually has to that.
     */
    fulfilledAt: timestamp("fulfilled_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("orders_customer_idx").on(table.customerId, table.createdAt),
    check("orders_subtotal_non_negative", sql`${table.subtotalRial} >= 0`),
    check("orders_total_non_negative", sql`${table.totalRial} >= 0`),
    check("orders_discount_bounded", sql`${table.discountRial} <= ${table.subtotalRial}`),
  ],
);

/**
 * One row per (lot, pack size) actually cut for the order. A single cart line
 * ("5 packs of 10kg Tarom Hashemi") can become two order lines if FEFO had to
 * split it across an old and a new lot — that split is the point: it is what
 * makes the shipped bags match their lot passports.
 */
export const orderLines = pgTable(
  "order_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    varietyId: uuid("variety_id")
      .notNull()
      .references(() => varieties.id, { onDelete: "restrict" }),
    lotId: uuid("lot_id")
      .notNull()
      .references(() => lots.id, { onDelete: "restrict" }),
    skuId: uuid("sku_id").references(() => skus.id, { onDelete: "set null" }),
    packSizeG: integer("pack_size_g").notNull(),
    packs: integer("packs").notNull(),
    /** Snapshot of the pack's price at checkout; never re-derived later. */
    unitPriceRial: bigint("unit_price_rial", { mode: "number" }).notNull(),
    lineTotalRial: bigint("line_total_rial", { mode: "number" }).notNull(),
    lineWeightG: bigint("line_weight_g", { mode: "number" }).notNull(),
  },
  (table) => [
    index("order_lines_order_idx").on(table.orderId),
    index("order_lines_lot_idx").on(table.lotId),
    check("order_lines_packs_positive", sql`${table.packs} > 0`),
  ],
);

/**
 * One row per payment attempt. Orders can accumulate several rows (a failed
 * attempt, then a retry) — the order's own `status` is the single source of
 * truth for whether the customer has actually paid, never the presence of a
 * row here.
 */
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    provider: paymentProviderEnum("provider").notNull(),
    /** The gateway's token for this attempt; what the callback URL carries back. */
    authority: varchar("authority", { length: 64 }).notNull().unique(),
    status: paymentStatusEnum("status").notNull().default("pending"),
    amountRial: bigint("amount_rial", { mode: "number" }).notNull(),
    /** The gateway's reference number for a completed transaction. */
    refId: varchar("ref_id", { length: 64 }),
    receiptImageUrl: text("receipt_image_url"),
    receiptTrackingCode: varchar("receipt_tracking_code", { length: 64 }),
    receiptNote: text("receipt_note"),
    cardLastFour: varchar("card_last_four", { length: 4 }),
    failureReason: text("failure_reason"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("payments_order_idx").on(table.orderId),
    check("payments_amount_positive", sql`${table.amountRial} > 0`),
  ],
);

export type Cart = typeof carts.$inferSelect;
export type CartItem = typeof cartItems.$inferSelect;
export type NewCartItem = typeof cartItems.$inferInsert;
export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderLine = typeof orderLines.$inferSelect;
export type NewOrderLine = typeof orderLines.$inferInsert;
export const fakePaymentOutcomes = pgTable("fake_payment_outcomes", {
  authority: varchar("authority", { length: 128 }).primaryKey(),
  outcome: varchar("outcome", { length: 16 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
export type FakePaymentOutcome = typeof fakePaymentOutcomes.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type NewCoupon = typeof coupons.$inferInsert;
export type PickupLocation = typeof pickupLocations.$inferSelect;
export type NewPickupLocation = typeof pickupLocations.$inferInsert;
export type PickupLocationInventory = typeof pickupLocationInventory.$inferSelect;
export type NewPickupLocationInventory = typeof pickupLocationInventory.$inferInsert;

