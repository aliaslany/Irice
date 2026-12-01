/**
 * Integration tests against a real Postgres database (DATABASE_URL).
 *
 * These exercise the actual transactions — row locks, check constraints,
 * idempotency keys — not mocks. This is the module the person who asked for
 * this build named as their own weak spot, so it gets the highest bar of
 * verification in the codebase: every claim below is checked against real
 * database state after the call, not just against a returned value.
 */
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db/client";
import {
  addresses,
  bankAccounts,
  cartItems,
  carts,
  customerBadges,
  customers,
  coupons,
  lots,
  loyaltyLedger,
  orderLines,
  orders,
  payments,
  pickupLocations,
  pickupLocationInventory,
  shippingMethods,
  shippingZones,
  skus,
  stockMovements,
  stockReservations,
  storeSettings,
  varieties,
} from "../../db/schema/index";
import { fromToman } from "../../globals/money";
import { kg } from "../../globals/weight";
import { DomainError } from "../../globals/errors";
import { resetEnvCache } from "../../globals/config";
import { derivePrice } from "../pricing/price";
import { FakePaymentProvider, recordFakeOutcome, resetPaymentProviderCache } from "../payments";
import { getActiveBankAccount } from "../payments/bank-accounts";
import { invalidateSettingsCache } from "../settings/store-settings";
import { cancelOrder, expireStaleHolds, placeOrder, retryPayment, settlePendingPayment, verifyPayment } from "./checkout";
import { DEFAULT_SHIPPING_METHOD_ROWS, DEFAULT_SHIPPING_ZONE_ROWS } from "../shipping/queries";

const SITE_URL = "https://test.irice.local";

describe("checkout ownership, configuration and settlement boundaries", () => {
  it.each(["subtotal", "total"] as const)("rejects a stale expected %s without changing the cart, stock or order", async (field) => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    await expect(placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0,
      ...(field === "subtotal" ? { expectedSubtotalRial: 1 } : { expectedSubtotalRial: fromToman(600_000), expectedTotalRial: 1 }),
      siteUrl: SITE_URL })).rejects.toMatchObject({ code: "CHECKOUT_QUOTE_CHANGED" });
    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(payments)).toHaveLength(0);
    expect(await db.select().from(stockReservations)).toHaveLength(0);
    expect(await db.select().from(cartItems).where(eq(cartItems.cartId, cartId))).toHaveLength(1);
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(100), quantityReservedG: 0 });
  });

  it("accepts the selected center's quoted subtotal and total when its available lot has a different price", async () => {
    const fx = await seedFixture();
    const centerPrice = fromToman(700_000);
    const [centerLot] = await db.insert(lots).values({ varietyId: fx.varietyId, code: "CENTER-1406-01",
      originProvince: "گیلان", originCity: "تالش", harvestYear: 1406, grade: "momtaz", pricePerKgRial: centerPrice,
      quantityOnHandG: kg(10), status: "active" }).returning();
    await db.insert(skus).values({ lotId: centerLot!.id, packSizeG: 1000, priceRial: centerPrice, isActive: true });
    const location = await seedPickupCenter(centerLot!.id, kg(1));
    const placed = await placeOrder({ cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup", pickupLocationId: location.id,
      expectedSubtotalRial: centerPrice, expectedTotalRial: centerPrice, siteUrl: SITE_URL });
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0])
      .toMatchObject({ subtotalRial: centerPrice, totalRial: centerPrice, shippingFeeRial: 0 });
    expect((await db.select().from(orderLines).where(eq(orderLines.orderId, placed.orderId)))[0])
      .toMatchObject({ lotId: centerLot!.id, unitPriceRial: centerPrice });
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]?.quantityReservedG).toBe(0);
  });

  it("does not create a payment attempt for another customer's order", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL });
    await expect(retryPayment(placed.orderId, randomUUID(), SITE_URL)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.select().from(payments).where(eq(payments.orderId, placed.orderId))).toHaveLength(1);
  });

  it("refuses a retry after its stock lease expired", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL });
    await db.update(stockReservations).set({ expiresAt: new Date(0) }).where(eq(stockReservations.orderId, placed.orderId));
    await expect(retryPayment(placed.orderId, fx.customerId, SITE_URL)).rejects.toMatchObject({ code: "RESERVATION_EXPIRED" });
    expect(await db.select().from(payments).where(eq(payments.orderId, placed.orderId))).toHaveLength(1);
  });

  it("rejects deleted packs rather than allocating them", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    await db.update(skus).set({ deletedAt: new Date() }).where(and(eq(skus.lotId, fx.lotId), eq(skus.packSizeG, 1000)));
    await expect(placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL })).rejects.toBeInstanceOf(DomainError);
    expect(await db.select().from(orders)).toHaveLength(0);
  });

  it("rejects inactive shipping methods and pickup without an active center", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    await db.update(shippingMethods).set({ isActive: false }).where(eq(shippingMethods.code, "tipax"));
    const input = { cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL };
    await expect(placeOrder({ ...input, shippingMethod: "tipax" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(placeOrder({ ...input, shippingMethod: "in_person" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(placeOrder({ ...input, deliveryMethod: "pickup", pickupLocationId: randomUUID() })).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.select().from(orders)).toHaveLength(0);
  });

  it("permits active pickup without applying destination shipping-zone rules", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    await db.delete(shippingZones);
    const location = await seedPickupCenter(fx.lotId, kg(10));
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup", pickupLocationId: location.id, siteUrl: SITE_URL });
    const [order] = await db.select().from(orders).where(eq(orders.id, placed.orderId));
    expect(order).toMatchObject({ shippingFeeRial: 0, shippingMethod: "in_person", deliveryMethod: "pickup", pickupLocationId: location.id });
  });

  it("does not offer global stock as pickup inventory when the selected center has zero grams", async () => {
    const fx = await seedFixture();
    const location = await seedPickupCenter(fx.lotId, 0);
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    await expect(placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup", pickupLocationId: location.id, siteUrl: SITE_URL }))
      .rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect(await db.select().from(orders)).toHaveLength(0);
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]?.quantityReservedG).toBe(0);
  });

  it("holds the last center pack for only one of two concurrent pickup checkouts", async () => {
    const fx = await seedFixture();
    const location = await seedPickupCenter(fx.lotId, kg(1));
    const base = { customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup" as const, pickupLocationId: location.id, siteUrl: SITE_URL };
    const cartIds = [await seedCart(fx.customerId, fx.varietyId, 1000, 1), await seedCart(fx.customerId, fx.varietyId, 1000, 1)];
    const results = await Promise.allSettled(cartIds.map((cartId) => placeOrder({ ...base, cartId })));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]?.quantityReservedG).toBe(kg(1));
    expect((await db.select().from(pickupLocationInventory).where(eq(pickupLocationInventory.pickupLocationId, location.id)))[0]?.quantityOnHandG).toBe(kg(1));
  });

  it("makes center grams available again after cancellation or reservation expiry", async () => {
    const fx = await seedFixture();
    const location = await seedPickupCenter(fx.lotId, kg(1));
    const base = { customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup" as const, pickupLocationId: location.id, siteUrl: SITE_URL };
    const first = await placeOrder({ ...base, cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1) });
    await cancelOrder(first.orderId, fx.customerId);
    const second = await placeOrder({ ...base, cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1) });
    await db.update(stockReservations).set({ expiresAt: new Date(0) }).where(eq(stockReservations.orderId, second.orderId));
    const third = await placeOrder({ ...base, cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1) });
    expect(third.orderId).not.toBe(second.orderId);
    expect((await db.select().from(orders).where(eq(orders.id, second.orderId)))[0]?.status).toBe("cancelled");
    expect((await db.select().from(pickupLocationInventory).where(eq(pickupLocationInventory.pickupLocationId, location.id)))[0]?.quantityOnHandG).toBe(kg(1));
  });

  it("decrements selected-center and global inventory once when payment settles", async () => {
    const fx = await seedFixture();
    const location = await seedPickupCenter(fx.lotId, kg(5));
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 2);
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup", pickupLocationId: location.id, paymentMethod: "card_to_card", ...await bankTransferDetails(), siteUrl: SITE_URL });
    const [payment] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    await db.transaction((tx) => settlePendingPayment(tx, payment!.id));
    await db.transaction((tx) => settlePendingPayment(tx, payment!.id));
    expect((await db.select().from(pickupLocationInventory).where(eq(pickupLocationInventory.pickupLocationId, location.id)))[0]?.quantityOnHandG).toBe(kg(3));
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(98), quantityReservedG: 0 });
  });

  it("rolls settlement back if an administrator removed reserved center stock", async () => {
    const fx = await seedFixture();
    const location = await seedPickupCenter(fx.lotId, kg(1));
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup", pickupLocationId: location.id, paymentMethod: "card_to_card", ...await bankTransferDetails(), siteUrl: SITE_URL });
    await db.update(pickupLocationInventory).set({ quantityOnHandG: 0 }).where(eq(pickupLocationInventory.pickupLocationId, location.id));
    const [payment] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    await expect(db.transaction((tx) => settlePendingPayment(tx, payment!.id))).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect((await db.select().from(payments).where(eq(payments.id, payment!.id)))[0]?.status).toBe("pending");
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(100), quantityReservedG: kg(1) });
  });

  it("shares the center budget across different package sizes in the same cart", async () => {
    const fx = await seedFixture();
    const location = await seedPickupCenter(fx.lotId, kg(5));
    const cartId = await seedCart(fx.customerId, fx.varietyId, 5000, 1);
    await db.insert(cartItems).values({ cartId, varietyId: fx.varietyId, packSizeG: 1000, quantity: 1 });
    await expect(placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, deliveryMethod: "pickup", pickupLocationId: location.id, siteUrl: SITE_URL }))
      .rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect(await db.select().from(orders)).toHaveLength(0);
  });

  it("settles card-to-card stock and rewards once through the shared payment path", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, paymentMethod: "card_to_card", ...await bankTransferDetails(), siteUrl: SITE_URL });
    const [payment] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    const result = await db.transaction((tx) => settlePendingPayment(tx, payment!.id, { requireUnexpiredHold: true }));
    expect(result.success).toBe(true);
    const replay = await db.transaction((tx) => settlePendingPayment(tx, payment!.id, { requireUnexpiredHold: true }));
    expect(replay.reward).toBeUndefined();
    const [lot] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lot).toMatchObject({ quantityOnHandG: kg(99), quantityReservedG: 0 });
    expect(await db.select().from(stockMovements).where(eq(stockMovements.orderId, placed.orderId))).toHaveLength(1);
    expect(await db.select().from(loyaltyLedger).where(and(eq(loyaltyLedger.orderId, placed.orderId), eq(loyaltyLedger.reason, "earn_purchase")))).toHaveLength(1);
  });

  it("reserves coupon quota for pending orders, releases cancellation, counts successful payment once", async () => {
    const fx = await seedFixture();
    const [coupon] = await db.insert(coupons).values({ code: "ONLYONE", discountType: "percentage", discountValue: 10, usageLimit: 1 }).returning();
    const base = { customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, couponCode: "ONLYONE", paymentMethod: "card_to_card" as const, ...await bankTransferDetails(), siteUrl: SITE_URL };
    const first = await placeOrder({ ...base, cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1) });
    expect((await db.select().from(coupons).where(eq(coupons.id, coupon!.id)))[0]?.usageCount).toBe(0);
    const nextCart = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    await expect(placeOrder({ ...base, cartId: nextCart })).rejects.toMatchObject({ code: "VALIDATION" });
    await cancelOrder(first.orderId, fx.customerId);
    const second = await placeOrder({ ...base, cartId: nextCart });
    const [payment] = await db.select().from(payments).where(eq(payments.orderId, second.orderId));
    await db.transaction((tx) => settlePendingPayment(tx, payment!.id));
    await db.transaction((tx) => settlePendingPayment(tx, payment!.id));
    expect((await db.select().from(coupons).where(eq(coupons.id, coupon!.id)))[0]?.usageCount).toBe(1);
  });

  it("rolls cancellation back with its audit hook", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL });
    await expect(cancelOrder(placed.orderId, fx.customerId, async () => { throw new Error("audit unavailable"); })).rejects.toThrow("audit unavailable");
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("pending_payment");
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]?.quantityReservedG).toBe(kg(1));
  });
});

async function resetDb(): Promise<void> {
  await db.execute(`truncate table
    loyalty_ledger, customer_badges, payments, order_lines, orders,
    stock_reservations, stock_movements, cart_items, carts, addresses,
    otp_codes, customers, skus, lot_certificates, lot_price_history, lots, varieties,
    coupons, pickup_locations, shipping_methods, shipping_zones, bank_accounts, store_settings
    restart identity cascade`);
}

interface Fixture {
  varietyId: string;
  varietySlug: string;
  lotId: string;
  lotCode: string;
  customerId: string;
  addressId: string;
}

async function seedPickupCenter(lotId: string, quantityOnHandG: number) {
  const [location] = await db.insert(pickupLocations).values({ titleFa: "انبار", addressFa: "نشانی انبار", city: "رشت", province: "گیلان", phone: "09120000001", operatingHoursFa: "۹ تا ۱۷", isActive: true }).returning();
  await db.insert(pickupLocationInventory).values({ pickupLocationId: location!.id, lotId, quantityOnHandG });
  return location!;
}

/** One variety, one lot with a known price, one customer with one address. */
async function seedFixture(overrides: { quantityKg?: number; pricePerKgToman?: number } = {}): Promise<Fixture> {
  const pricePerKgRial = fromToman(overrides.pricePerKgToman ?? 600_000);
  const quantityOnHandG = kg(overrides.quantityKg ?? 100);

  const [variety] = await db
    .insert(varieties)
    .values({ slug: "test-variety", nameFa: "برنج آزمایشی", grainType: "long", isPublished: true })
    .returning();
  const [lot] = await db
    .insert(lots)
    .values({
      varietyId: variety!.id,
      code: "TEST-1405-01",
      originProvince: "گیلان",
      originCity: "تالش",
      harvestYear: 1405,
      grade: "momtaz",
      pricePerKgRial,
      quantityOnHandG,
      status: "active",
    })
    .returning();

  for (const packSizeG of [1000, 5000, 10_000, 20_000]) {
    const { totalRial } = derivePrice({ pricePerKgRial, packSizeG: kg(packSizeG / 1000) });
    await db.insert(skus).values({ lotId: lot!.id, packSizeG, priceRial: totalRial, isActive: true });
  }

  const [customer] = await db.insert(customers).values({ mobile: "09120000001" }).returning();
  const [address] = await db
    .insert(addresses)
    .values({
      customerId: customer!.id,
      recipientName: "مشتری آزمایشی",
      recipientMobile: "09120000001",
      province: "گیلان",
      city: "رشت",
      line1: "خیابان آزمایشی، پلاک ۱",
      isDefault: true,
    })
    .returning();

  return {
    varietyId: variety!.id,
    varietySlug: variety!.slug,
    lotId: lot!.id,
    lotCode: lot!.code,
    customerId: customer!.id,
    addressId: address!.id,
  };
}

async function seedCart(customerId: string, varietyId: string, packSizeG: number, quantity: number) {
  // A distinct token every call: a customer can have more than one cart
  // sequentially in a test (e.g. a second order after the first one paid).
  const [cart] = await db.insert(carts).values({ cartToken: randomUUID(), customerId }).returning();
  await db.insert(cartItems).values({ cartId: cart!.id, varietyId, packSizeG, quantity });
  return cart!.id;
}

async function bankTransferDetails() {
  const bank = await getActiveBankAccount();
  if (!bank) throw new Error("missing synthetic bank fixture");
  return { bankAccountId: bank.id, bankAccountUpdatedAt: bank.updatedAt, receiptTrackingCode: "TEST-RECEIPT-123" };
}

function configureSyntheticDigipayMerchant() {
  vi.stubEnv("DIGIPAY_CLIENT_ID", "local-test-client");
  vi.stubEnv("DIGIPAY_CLIENT_SECRET", "local-test-secret");
  vi.stubEnv("DIGIPAY_USERNAME", "local-test-user");
  vi.stubEnv("DIGIPAY_PASSWORD", "local-test-password");
  resetEnvCache();
  resetPaymentProviderCache();
}

function stubDigipayNetwork(verificationAmount?: number) {
  let ticket: { providerId: string; amount: number } | undefined;
  const respond = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const path = String(url);
    if (path.endsWith("/oauth/token")) return respond({ access_token: "local-test-token", expires_in: 3600 });
    if (path.endsWith("/tickets/business?type=11")) {
      ticket = JSON.parse(init!.body as string) as typeof ticket;
      return respond({ result: { status: 0 }, ticket: "unrelated-gateway-ticket", redirectUrl: "https://api.mydigipay.com/web-pay/local-test-ticket" });
    }
    if (path.endsWith("/purchases/verify?type=13") && ticket) {
      const callback = JSON.parse(init!.body as string) as { trackingCode: string; providerId: string };
      return respond({ result: { status: 0 }, providerId: callback.providerId, trackingCode: callback.trackingCode,
        amount: verificationAmount ?? ticket.amount });
    }
    throw new Error("unexpected synthetic DigiPay request");
  });
}

beforeAll(() => {
  invalidateSettingsCache();
  resetPaymentProviderCache();
});

beforeEach(async () => {
  resetEnvCache();
  invalidateSettingsCache();
  resetPaymentProviderCache();
  await resetDb();
  await db.insert(shippingMethods).values(DEFAULT_SHIPPING_METHOD_ROWS);
  await db.insert(shippingZones).values(DEFAULT_SHIPPING_ZONE_ROWS);
  // These checksum-valid values are synthetic and are never a live recipient.
  await db.insert(bankAccounts).values({ bankName: "بانک آزمایشی", accountHolder: "گیرنده آزمایشی",
    cardNumber: "6000000000000007", iban: "IR220000000000000000000001", isActive: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetEnvCache();
  invalidateSettingsCache();
  resetPaymentProviderCache();
});

// Leaves the dev database clean after the file's last test, so test
// fixtures ('split-variety', throwaway customers) never linger to
// pollute a manual inspection of the database or, worse, get baked
// into a static page built shortly after the suite runs.
afterAll(async () => {
  await resetDb();
});

describe("placeOrder() + verifyPayment(): the happy path", () => {
  it.each(["success", "failure"] as const)("rolls back payment outcome %s, stock and rewards if its audit hook fails", async (outcome) => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 10_000, 1);
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL });
    const authority = placed.redirectUrl.split("/pay/fake/")[1]!;
    await recordFakeOutcome(authority, outcome);
    await expect(verifyPayment(authority, SITE_URL, async () => { throw new Error("audit unavailable"); })).rejects.toThrow("audit unavailable");
    const [payment] = await db.select().from(payments).where(eq(payments.authority, authority));
    const [order] = await db.select().from(orders).where(eq(orders.id, placed.orderId));
    const [lot] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(payment?.status).toBe("pending");
    expect(order?.status).toBe("pending_payment");
    expect(lot?.quantityOnHandG).toBe(kg(100));
    expect(lot?.quantityReservedG).toBe(kg(10));
    expect(await db.select().from(loyaltyLedger).where(eq(loyaltyLedger.customerId, fx.customerId))).toHaveLength(0);
    const result = await verifyPayment(authority, SITE_URL);
    expect(result.success).toBe(outcome === "success");
  });

  it("reserves stock, charges the snapshotted price, and leaves an auditable trail", async () => {
    const fx = await seedFixture({ quantityKg: 100, pricePerKgToman: 600_000 });
    const cartId = await seedCart(fx.customerId, fx.varietyId, 10_000, 2); // 2 packs of 10kg

    const placed = await placeOrder({
      cartId,
      customerId: fx.customerId,
      addressId: fx.addressId,
      pointsToRedeem: 0,
      siteUrl: SITE_URL,
    });

    expect(placed.orderNumber).toMatch(/^IR-/);
    expect(placed.redirectUrl).toContain("/pay/fake/");

    const [order] = await db.select().from(orders).where(eq(orders.id, placed.orderId));
    expect(order?.status).toBe("pending_payment");
    expect(order?.totalWeightG).toBe(kg(20));

    // The cart must be emptied immediately at checkout, not at payment.
    const remainingCartItems = await db.select().from(cartItems).where(eq(cartItems.cartId, cartId));
    expect(remainingCartItems).toHaveLength(0);

    // Reservation exists and the lot's reserved counter reflects it.
    const reservations = await db
      .select()
      .from(stockReservations)
      .where(eq(stockReservations.orderId, placed.orderId));
    expect(reservations).toHaveLength(1);
    expect(reservations[0]?.status).toBe("active");
    expect(reservations[0]?.quantityG).toBe(kg(20));

    const [lotAfterReserve] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lotAfterReserve?.quantityReservedG).toBe(kg(20));
    expect(lotAfterReserve?.quantityOnHandG).toBe(kg(100)); // reservation never touches on_hand

    const [payment] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    expect(payment?.status).toBe("pending");
    expect(payment?.provider).toBe("fake");

    // --- pay ---
    const authority = placed.redirectUrl.split("/pay/fake/")[1]!;
    await recordFakeOutcome(authority, "success");
    const verified = await verifyPayment(authority, SITE_URL);

    expect(verified.success).toBe(true);
    expect(verified.reward?.pointsEarned).toBeGreaterThan(0);
    expect(verified.reward?.newBadges.map((b) => b.code)).toContain("first_harvest");

    const [orderAfterPay] = await db.select().from(orders).where(eq(orders.id, placed.orderId));
    expect(orderAfterPay?.status).toBe("paid");
    expect(orderAfterPay?.paidAt).not.toBeNull();
    expect(orderAfterPay?.pointsEarned).toBe(verified.reward?.pointsEarned);

    // on_hand actually decreased by exactly the weight sold; reserved is back to zero.
    const [lotAfterPay] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lotAfterPay?.quantityOnHandG).toBe(kg(80));
    expect(lotAfterPay?.quantityReservedG).toBe(0);

    const [reservationAfterPay] = await db
      .select()
      .from(stockReservations)
      .where(eq(stockReservations.orderId, placed.orderId));
    expect(reservationAfterPay?.status).toBe("consumed");

    // Exactly one `sale` stock_movement, matching the weight sold, tagged to this order.
    const movements = await db.select().from(stockMovements).where(eq(stockMovements.orderId, placed.orderId));
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ reason: "sale", deltaG: -kg(20) });

    // Points ledger and cache agree.
    const ledgerRows = await db.select().from(loyaltyLedger).where(eq(loyaltyLedger.customerId, fx.customerId));
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0]?.reason).toBe("earn_purchase");
    const [customerAfter] = await db.select().from(customers).where(eq(customers.id, fx.customerId));
    expect(customerAfter?.pointsBalanceCache).toBe(ledgerRows[0]!.deltaPoints);
    expect(customerAfter?.totalKgPurchasedCache).toBe(20);

    const badges = await db.select().from(customerBadges).where(eq(customerBadges.customerId, fx.customerId));
    expect(badges.map((b) => b.badgeCode)).toContain("first_harvest");
  });

  it("is idempotent: replaying the same successful callback changes nothing further", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 10_000, 1);
    const placed = await placeOrder({
      cartId,
      customerId: fx.customerId,
      addressId: fx.addressId,
      pointsToRedeem: 0,
      siteUrl: SITE_URL,
    });
    const authority = placed.redirectUrl.split("/pay/fake/")[1]!;
    await recordFakeOutcome(authority, "success");

    const first = await verifyPayment(authority, SITE_URL);
    const second = await verifyPayment(authority, SITE_URL);

    expect(first.success).toBe(true);
    expect(second.success).toBe(true);
    expect(second.reward).toBeUndefined(); // nothing new to celebrate on replay

    const [lotAfter] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lotAfter?.quantityOnHandG).toBe(kg(90)); // decremented exactly once, not twice

    const movements = await db.select().from(stockMovements).where(eq(stockMovements.orderId, placed.orderId));
    expect(movements).toHaveLength(1);

    const ledgerRows = await db.select().from(loyaltyLedger).where(eq(loyaltyLedger.customerId, fx.customerId));
    expect(ledgerRows).toHaveLength(1); // earned once, not twice
  });
});

describe("placeOrder(): stock exhaustion", () => {
  it("refuses to allocate a partial order and leaves no trace on failure", async () => {
    const fx = await seedFixture({ quantityKg: 15 }); // only one whole 10kg pack available
    const cartId = await seedCart(fx.customerId, fx.varietyId, 10_000, 2); // asks for two

    await expect(
      placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL }),
    ).rejects.toThrow(DomainError);

    // Nothing was created: no order, no reservation, no reserved grams, and
    // — because the whole allocation ran inside one transaction — the cart
    // still has its item, so the customer can simply try again.
    const orderRows = await db.select().from(orders);
    expect(orderRows).toHaveLength(0);
    const [lotAfter] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lotAfter?.quantityReservedG).toBe(0);
    const remainingCartItems = await db.select().from(cartItems).where(eq(cartItems.cartId, cartId));
    expect(remainingCartItems).toHaveLength(1);
  });
});

describe("payment failure and retry", () => {
  it("keeps a failed gateway start on a saved order and retries with a new correlated attempt and customer mobile", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const request = vi.spyOn(FakePaymentProvider.prototype, "requestPayment")
      .mockRejectedValueOnce(new Error("sensitive provider response must not be stored"));

    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId,
      pointsToRedeem: 0, siteUrl: SITE_URL });
    expect(placed.redirectUrl).toBe(`/orders/${placed.orderId}?payment=start_failed`);
    const [firstAttempt] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    expect(firstAttempt).toMatchObject({ status: "failed", provider: "fake", failureReason: "gateway_request_failed:fake:unavailable" });
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("payment_failed");
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]?.quantityReservedG).toBe(kg(1));
    expect(await db.select().from(cartItems).where(eq(cartItems.cartId, cartId))).toHaveLength(0);
    expect(request.mock.calls[0]?.[0]).toMatchObject({ mobile: "09120000001", orderId: placed.orderId, paymentAttemptId: firstAttempt!.id });

    const retry = await retryPayment(placed.orderId, fx.customerId, SITE_URL);
    expect(retry.redirectUrl).toContain("/pay/fake/");
    const attempts = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    const secondAttempt = attempts.find((attempt) => attempt.id !== firstAttempt!.id);
    expect(attempts).toHaveLength(2);
    expect(secondAttempt).toMatchObject({ status: "pending", provider: "fake" });
    expect(request.mock.calls[1]?.[0]).toMatchObject({ mobile: "09120000001", orderId: placed.orderId, paymentAttemptId: secondAttempt!.id });
    expect(request.mock.calls[1]?.[0].paymentAttemptId).not.toBe(request.mock.calls[0]?.[0].paymentAttemptId);
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("pending_payment");
  });

  it("rejects unconfigured DigiPay before removing cart items or reserving inventory", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    for (const name of ["DIGIPAY_CLIENT_ID", "DIGIPAY_CLIENT_SECRET", "DIGIPAY_USERNAME", "DIGIPAY_PASSWORD"]) vi.stubEnv(name, "");
    resetEnvCache();
    const outbound = vi.spyOn(globalThis, "fetch");
    await expect(placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId,
      pointsToRedeem: 0, paymentMethod: "digipay", siteUrl: SITE_URL })).rejects.toThrow("CONFIGURATION_MISSING");
    expect(outbound).not.toHaveBeenCalled();
    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(payments)).toHaveLength(0);
    expect(await db.select().from(stockReservations)).toHaveLength(0);
    expect(await db.select().from(cartItems).where(eq(cartItems.cartId, cartId))).toHaveLength(1);
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]?.quantityReservedG).toBe(0);
  });

  it("keeps the reservation alive after a failed attempt so a retry can reuse it", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 10_000, 1);
    const placed = await placeOrder({
      cartId,
      customerId: fx.customerId,
      addressId: fx.addressId,
      pointsToRedeem: 0,
      siteUrl: SITE_URL,
    });
    const authority = placed.redirectUrl.split("/pay/fake/")[1]!;
    await recordFakeOutcome(authority, "failure");

    const result = await verifyPayment(authority, SITE_URL);
    expect(result.success).toBe(false);

    const [orderAfterFail] = await db.select().from(orders).where(eq(orders.id, placed.orderId));
    expect(orderAfterFail?.status).toBe("payment_failed");

    // The hold is untouched — a retry must not need to re-check stock.
    const [lotAfterFail] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lotAfterFail?.quantityReservedG).toBe(kg(10));

    const retried = await retryPayment(placed.orderId, fx.customerId, SITE_URL);
    expect(retried.redirectUrl).toContain("/pay/fake/");

    const [orderAfterRetry] = await db.select().from(orders).where(eq(orders.id, placed.orderId));
    expect(orderAfterRetry?.status).toBe("pending_payment");

    const newAuthority = retried.redirectUrl.split("/pay/fake/")[1]!;
    await recordFakeOutcome(newAuthority, "success");
    const secondAttempt = await verifyPayment(newAuthority, SITE_URL);
    expect(secondAttempt.success).toBe(true);

    const [lotAfterSuccess] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lotAfterSuccess?.quantityOnHandG).toBe(kg(90));
    expect(lotAfterSuccess?.quantityReservedG).toBe(0);
  });
});

describe("card-to-card recipient integrity", () => {
  it("refuses gateway callbacks for a manual receipt without failing its payment or consuming stock", async () => {
    const fx = await seedFixture();
    const placed = await placeOrder({ cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, paymentMethod: "card_to_card",
      ...await bankTransferDetails(), siteUrl: SITE_URL });
    const [attempt] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    const outbound = vi.spyOn(FakePaymentProvider.prototype, "verifyPayment");
    await expect(verifyPayment(attempt!.authority, SITE_URL)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(verifyPayment(undefined, SITE_URL, undefined, { providerId: attempt!.authority, orderId: placed.orderId }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(outbound).not.toHaveBeenCalled();
    expect((await db.select().from(payments).where(eq(payments.id, attempt!.id)))[0]?.status).toBe("pending");
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("pending_payment");
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(100), quantityReservedG: kg(1) });
    expect(await db.select().from(stockMovements)).toHaveLength(0);
  });

  it.each(["disabled", "deleted", "changed", "missing-version", "different-account"] as const)(
    "rejects a %s recipient before changing the cart or order inventory", async (mode) => {
      const fx = await seedFixture();
      const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
      const details = await bankTransferDetails();
      if (mode === "disabled") await db.update(bankAccounts).set({ isActive: false });
      if (mode === "deleted") await db.update(bankAccounts).set({ deletedAt: new Date() });
      if (mode === "changed") await db.update(bankAccounts).set({ accountHolder: "گیرنده جدید", updatedAt: new Date(Date.now() + 1000) });
      if (mode === "missing-version") details.bankAccountUpdatedAt = "";
      if (mode === "different-account") details.bankAccountId = randomUUID();

      await expect(placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0,
        paymentMethod: "card_to_card", ...details, siteUrl: SITE_URL })).rejects.toMatchObject({ code: "BANK_ACCOUNT_CHANGED" });
      expect(await db.select().from(orders)).toHaveLength(0);
      expect(await db.select().from(payments)).toHaveLength(0);
      expect(await db.select().from(stockReservations)).toHaveLength(0);
      expect(await db.select().from(cartItems).where(eq(cartItems.cartId, cartId))).toHaveLength(1);
      expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]?.quantityReservedG).toBe(0);
    },
  );

  it("requires receipt evidence before creating a manual-payment order", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    await expect(placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0,
      paymentMethod: "card_to_card", ...await bankTransferDetails(), receiptTrackingCode: "   ", siteUrl: SITE_URL }))
      .rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.select().from(orders)).toHaveLength(0);
    expect(await db.select().from(cartItems).where(eq(cartItems.cartId, cartId))).toHaveLength(1);
  });

  it("preserves the recipient shown at checkout when an administrator later changes the active account", async () => {
    const fx = await seedFixture();
    const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const shown = await getActiveBankAccount();
    const placed = await placeOrder({ cartId, customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0,
      paymentMethod: "card_to_card", ...await bankTransferDetails(), siteUrl: SITE_URL });
    await db.update(bankAccounts).set({ accountHolder: "گیرنده ویرایش‌شده", instructions: "راهنمای تازه", updatedAt: new Date(Date.now() + 1000) });
    const [payment] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    expect(payment?.bankAccountSnapshot).toEqual(shown);
    expect((await getActiveBankAccount())?.accountHolder).toBe("گیرنده ویرایش‌شده");
    expect(payment?.status).toBe("pending");
  });

  it("applies configured cardToCardReservationHours from store_settings instead of hardcoded 24h", async () => {
    const fx = await seedFixture();
    await db.insert(storeSettings).values({ id: "default", cardToCardReservationHours: 6 }).onConflictDoUpdate({
      target: storeSettings.id,
      set: { cardToCardReservationHours: 6 },
    });
    invalidateSettingsCache();
    const beforeMs = Date.now();
    const placed = await placeOrder({
      cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0,
      paymentMethod: "card_to_card", ...await bankTransferDetails(), siteUrl: SITE_URL,
    });
    const [hold] = await db.select().from(stockReservations).where(eq(stockReservations.orderId, placed.orderId));
    const hoursFromNow = (hold!.expiresAt.getTime() - beforeMs) / (60 * 60 * 1000);
    expect(hoursFromNow).toBeGreaterThan(5.9);
    expect(hoursFromNow).toBeLessThan(6.1);
  });
});

describe("DigiPay callback settlement correlation", () => {
  it("does not select a payment using only the order ID in an uncorrelated callback", async () => {
    const fx = await seedFixture();
    const placed = await placeOrder({ cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL });
    const outbound = vi.spyOn(FakePaymentProvider.prototype, "verifyPayment");
    for (const authority of [undefined, "unknown-gateway-ticket"]) {
      await expect(verifyPayment(authority, SITE_URL, undefined, { orderId: placed.orderId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    expect(outbound).not.toHaveBeenCalled();
    expect((await db.select().from(payments).where(eq(payments.orderId, placed.orderId)))[0]?.status).toBe("pending");
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("pending_payment");
  });

  it.each(["amount", "provider", "type", "tracking", "order", "absent-amount"] as const)(
    "rejects a callback with mismatched %s before verification or stock/reward changes", async (field) => {
      const fx = await seedFixture();
      configureSyntheticDigipayMerchant();
      const outbound = stubDigipayNetwork();
      const placed = await placeOrder({ cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
        customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, paymentMethod: "digipay", siteUrl: SITE_URL });
      const [attempt] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
      const callback: { providerId: string; trackingCode: string; type: string; orderId: string; amount?: string } = {
        providerId: attempt!.authority, trackingCode: "LOCAL-TRACK-123", type: "13", orderId: placed.orderId, amount: String(attempt!.amountRial),
      };
      if (field === "amount") callback.amount = "1";
      if (field === "provider") callback.providerId = `dp_${randomUUID()}`;
      if (field === "type") callback.type = "99";
      if (field === "tracking") callback.trackingCode = "";
      if (field === "order") callback.orderId = randomUUID();
      if (field === "absent-amount") delete callback.amount;

      await expect(verifyPayment(attempt!.authority, SITE_URL, undefined, callback)).rejects.toMatchObject({ code: "VALIDATION" });
      expect(outbound).toHaveBeenCalledTimes(2); // OAuth and ticket only; no verification.
      expect((await db.select().from(payments).where(eq(payments.id, attempt!.id)))[0]?.status).toBe("pending");
      expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("pending_payment");
      expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(100), quantityReservedG: kg(1) });
      expect(await db.select().from(stockMovements)).toHaveLength(0);
      expect(await db.select().from(loyaltyLedger)).toHaveLength(0);
    },
  );

  it("settles the matching persisted attempt once after authoritative verification and replays without another request", async () => {
    const fx = await seedFixture();
    configureSyntheticDigipayMerchant();
    const outbound = stubDigipayNetwork();
    const placed = await placeOrder({ cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, paymentMethod: "digipay", siteUrl: SITE_URL });
    const [attempt] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    expect(attempt!.authority).toBe(`dp_${attempt!.id}`);
    const ticket = JSON.parse(outbound.mock.calls[1]![1]!.body as string);
    expect(ticket).toMatchObject({ providerId: attempt!.authority, cellNumber: "09120000001", amount: attempt!.amountRial });
    expect(ticket.callbackUrl).toBe(`${SITE_URL}/pay/callback?gateway=digipay&orderId=${placed.orderId}`);
    const callback = { providerId: attempt!.authority, trackingCode: "LOCAL-TRACK-123", type: "13", orderId: placed.orderId, amount: String(attempt!.amountRial) };

    // The unrelated redirect ticket is not the merchant's persisted provider ID.
    const paid = await verifyPayment("unrelated-gateway-ticket", SITE_URL, undefined, callback);
    const replay = await verifyPayment(attempt!.authority, SITE_URL, undefined, callback);
    expect(paid.success).toBe(true);
    expect(paid.reward?.pointsEarned).toBeGreaterThan(0);
    expect(replay.success).toBe(true);
    expect(replay.reward).toBeUndefined();
    expect(outbound).toHaveBeenCalledTimes(3);
    expect(String(outbound.mock.calls[2]![0])).toContain("/purchases/verify?type=13");
    expect(JSON.parse(outbound.mock.calls[2]![1]!.body as string)).toEqual({ providerId: attempt!.authority, trackingCode: callback.trackingCode });
    expect((await db.select().from(payments).where(eq(payments.id, attempt!.id)))[0]).toMatchObject({ status: "paid", refId: callback.trackingCode });
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("paid");
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(99), quantityReservedG: 0 });
    expect(await db.select().from(stockMovements)).toHaveLength(1);
    expect(await db.select().from(loyaltyLedger).where(eq(loyaltyLedger.reason, "earn_purchase"))).toHaveLength(1);
  });

  it("does not settle when the gateway's verified amount differs despite a matching callback", async () => {
    const fx = await seedFixture();
    configureSyntheticDigipayMerchant();
    const outbound = stubDigipayNetwork(1);
    const placed = await placeOrder({ cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, paymentMethod: "digipay", siteUrl: SITE_URL });
    const [attempt] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    const callback = { providerId: attempt!.authority, trackingCode: "LOCAL-TRACK-123", type: "13", orderId: placed.orderId, amount: String(attempt!.amountRial) };
    await expect(verifyPayment(attempt!.authority, SITE_URL, undefined, callback))
      .rejects.toMatchObject({ reason: "VERIFICATION_MISMATCH", stage: "verification" });
    expect(outbound).toHaveBeenCalledTimes(3);
    expect((await db.select().from(payments).where(eq(payments.id, attempt!.id)))[0]?.status).toBe("pending");
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("pending_payment");
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(100), quantityReservedG: kg(1) });
    expect(await db.select().from(stockMovements)).toHaveLength(0);
    expect(await db.select().from(loyaltyLedger)).toHaveLength(0);
  });

  it("keeps a failed order unchanged if DigiPay configuration disappears before a retry", async () => {
    const fx = await seedFixture();
    configureSyntheticDigipayMerchant();
    const outbound = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("synthetic rejected credentials", { status: 401 }));
    const placed = await placeOrder({ cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, paymentMethod: "digipay", siteUrl: SITE_URL });
    expect(placed.redirectUrl).toBe(`/orders/${placed.orderId}?payment=start_failed`);
    const [attempt] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    expect(attempt).toMatchObject({ status: "failed", provider: "digipay", failureReason: "gateway_request_failed:digipay:authentication:AUTHENTICATION_FAILED" });
    for (const name of ["DIGIPAY_CLIENT_ID", "DIGIPAY_CLIENT_SECRET", "DIGIPAY_USERNAME", "DIGIPAY_PASSWORD"]) vi.stubEnv(name, "");
    resetEnvCache();
    resetPaymentProviderCache();
    await expect(retryPayment(placed.orderId, fx.customerId, SITE_URL)).rejects.toThrow("CONFIGURATION_MISSING");
    expect(outbound).toHaveBeenCalledTimes(1);
    expect(await db.select().from(payments).where(eq(payments.orderId, placed.orderId))).toHaveLength(1);
    expect((await db.select().from(orders).where(eq(orders.id, placed.orderId)))[0]?.status).toBe("payment_failed");
    expect((await db.select().from(stockReservations).where(eq(stockReservations.orderId, placed.orderId)))[0]?.status).toBe("active");
  });

  it("uses DB-backed DigiPay credentials in store_settings when env vars are unset", async () => {
    const fx = await seedFixture();
    for (const name of ["DIGIPAY_CLIENT_ID", "DIGIPAY_CLIENT_SECRET", "DIGIPAY_USERNAME", "DIGIPAY_PASSWORD"]) vi.stubEnv(name, "");
    resetEnvCache();
    await db.insert(storeSettings).values({
      id: "default",
      digipayClientId: "db-client",
      digipayClientSecret: "db-secret",
      digipayUsername: "db-user",
      digipayPassword: "db-password",
      digipaySellerId: "db-seller",
      digipaySupplierId: "db-supplier",
      digipayCategoryId: "rice",
    }).onConflictDoUpdate({
      target: storeSettings.id,
      set: {
        digipayClientId: "db-client",
        digipayClientSecret: "db-secret",
        digipayUsername: "db-user",
        digipayPassword: "db-password",
        digipaySellerId: "db-seller",
        digipaySupplierId: "db-supplier",
        digipayCategoryId: "rice",
      },
    });
    invalidateSettingsCache();
    resetPaymentProviderCache();
    const outbound = stubDigipayNetwork();
    const placed = await placeOrder({
      cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1),
      customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0,
      paymentMethod: "digipay", siteUrl: SITE_URL,
    });
    const [attempt] = await db.select().from(payments).where(eq(payments.orderId, placed.orderId));
    const callback = {
      providerId: attempt!.authority,
      trackingCode: "DB-TRACK-999",
      type: "13",
      orderId: placed.orderId,
      amount: String(attempt!.amountRial),
    };
    const verified = await verifyPayment(attempt!.authority, SITE_URL, undefined, callback);
    expect(verified.success).toBe(true);
    expect(outbound).toHaveBeenCalledTimes(3);
  });
});

describe("scheduled reservation expiry", () => {
  it("releases abandoned unpaid orders while preserving an expired legacy hold on a paid order", async () => {
    const fx = await seedFixture();
    const base = { customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, siteUrl: SITE_URL };
    const legacyPaid = await placeOrder({ ...base, cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1) });
    const abandoned = await placeOrder({ ...base, cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1) });
    // Old manual-payment data could mark an order paid without consuming its hold.
    await db.update(orders).set({ status: "paid", paidAt: new Date() }).where(eq(orders.id, legacyPaid.orderId));
    await db.update(orders).set({ status: "payment_failed" }).where(eq(orders.id, abandoned.orderId));
    await db.update(stockReservations).set({ expiresAt: new Date(0) });
    await db.transaction((tx) => expireStaleHolds(tx));
    await db.transaction((tx) => expireStaleHolds(tx));

    expect((await db.select().from(orders).where(eq(orders.id, legacyPaid.orderId)))[0]?.status).toBe("paid");
    expect((await db.select().from(stockReservations).where(eq(stockReservations.orderId, legacyPaid.orderId)))[0]?.status).toBe("active");
    expect((await db.select().from(orders).where(eq(orders.id, abandoned.orderId)))[0]?.status).toBe("cancelled");
    expect((await db.select().from(stockReservations).where(eq(stockReservations.orderId, abandoned.orderId)))[0]?.status).toBe("released");
    expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(100), quantityReservedG: kg(1) });
    expect(await db.select().from(stockMovements)).toHaveLength(0);
  });
});

describe("checkout and settlement lock ordering", () => {
  it("serializes a shared customer before the coupon while disjoint-lot checkout and settlement overlap", async () => {
    const fx = await seedFixture();
    const [coupon] = await db.insert(coupons).values({ code: "CONCURRENT", discountType: "percentage", discountValue: 10, usageLimit: 10 }).returning();
    const base = { customerId: fx.customerId, addressId: fx.addressId, pointsToRedeem: 0, couponCode: coupon!.code, siteUrl: SITE_URL };
    const first = await placeOrder({ ...base, cartId: await seedCart(fx.customerId, fx.varietyId, 1000, 1) });
    const [firstPayment] = await db.select().from(payments).where(eq(payments.orderId, first.orderId));
    const [otherVariety] = await db.insert(varieties).values({ slug: "parallel-variety", nameFa: "برنج موازی", grainType: "long", isPublished: true }).returning();
    const [otherLot] = await db.insert(lots).values({ varietyId: otherVariety!.id, code: "PARALLEL-1405-01",
      originProvince: "گیلان", originCity: "تالش", harvestYear: 1405, grade: "momtaz", pricePerKgRial: fromToman(600_000),
      quantityOnHandG: kg(10), status: "active" }).returning();
    await db.insert(skus).values({ lotId: otherLot!.id, packSizeG: 1000, priceRial: fromToman(600_000), isActive: true });
    const nextCartId = await seedCart(fx.customerId, otherVariety!.id, 1000, 1);

    let releaseCustomer!: () => void;
    const release = new Promise<void>((resolve) => { releaseCustomer = resolve; });
    let blockerPid: number | undefined;
    const holder = db.transaction(async (tx) => {
      const [backend] = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
      await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, fx.customerId)).for("update");
      blockerPid = backend!.pid;
      await release;
    });
    const pending: Promise<unknown>[] = [holder];
    void holder.catch(() => {});
    try {
      await vi.waitFor(() => expect(blockerPid).toBeTypeOf("number"), { timeout: 3000, interval: 20 });
      const waitForCustomerWaiters = async (count: number) => {
        await vi.waitFor(async () => {
          const [row] = await db.execute<{ count: number }>(sql`
            with recursive blocked(pid) as (
              select pid from pg_stat_activity where ${blockerPid!} = any(pg_blocking_pids(pid))
              union
              select activity.pid from pg_stat_activity activity
                join blocked on blocked.pid = any(pg_blocking_pids(activity.pid))
            )
            select count(*)::int as count from pg_stat_activity activity join blocked using (pid)
            where datname = current_database() and wait_event_type = 'Lock' and query like '%"customers"%'`);
          expect(row!.count).toBe(count);
        }, { timeout: 3000, interval: 20 });
      };

      // Queue checkout first on the customer, then settlement. The old
      // coupon → customer settlement order held the coupon while waiting,
      // causing a cycle as soon as checkout acquired this customer lock.
      const checkout = placeOrder({ ...base, cartId: nextCartId });
      pending.push(checkout);
      void checkout.catch(() => {});
      await waitForCustomerWaiters(1);
      const settlement = db.transaction((tx) => settlePendingPayment(tx, firstPayment!.id));
      pending.push(settlement);
      void settlement.catch(() => {});
      await waitForCustomerWaiters(2);

      // This NOWAIT probe makes the lock-order regression deterministic:
      // settlement must still leave the coupon free until it has the customer.
      await db.transaction((tx) => tx.execute(sql`select id from coupons where id = ${coupon!.id} for update nowait`));
      releaseCustomer();
      const [second, settled] = await Promise.all([checkout, settlement]);
      expect(settled.success).toBe(true);
      expect((await db.select().from(orders).where(eq(orders.id, first.orderId)))[0]?.status).toBe("paid");
      expect((await db.select().from(orders).where(eq(orders.id, second.orderId)))[0]?.status).toBe("pending_payment");
      expect((await db.select().from(coupons).where(eq(coupons.id, coupon!.id)))[0]?.usageCount).toBe(1);
      expect((await db.select().from(lots).where(eq(lots.id, fx.lotId)))[0]).toMatchObject({ quantityOnHandG: kg(99), quantityReservedG: 0 });
      expect((await db.select().from(lots).where(eq(lots.id, otherLot!.id)))[0]).toMatchObject({ quantityOnHandG: kg(10), quantityReservedG: kg(1) });
      expect(await db.select().from(loyaltyLedger).where(eq(loyaltyLedger.reason, "earn_purchase"))).toHaveLength(1);
    } finally {
      releaseCustomer();
      await Promise.allSettled(pending);
    }
  }, 15_000);
});

describe("cancelOrder()", () => {
  it("releases the hold and refunds any redeemed points", async () => {
    const fx = await seedFixture();

    // Give the customer points to redeem: an initial small purchase.
    const cartId1 = await seedCart(fx.customerId, fx.varietyId, 20_000, 1);
    const placed1 = await placeOrder({
      cartId: cartId1,
      customerId: fx.customerId,
      addressId: fx.addressId,
      pointsToRedeem: 0,
      siteUrl: SITE_URL,
    });
    const auth1 = placed1.redirectUrl.split("/pay/fake/")[1]!;
    await recordFakeOutcome(auth1, "success");
    await verifyPayment(auth1, SITE_URL);

    const [customerWithPoints] = await db.select().from(customers).where(eq(customers.id, fx.customerId));
    const balanceBefore = customerWithPoints!.pointsBalanceCache;
    expect(balanceBefore).toBeGreaterThan(0);

    const cartId2 = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
    const placed2 = await placeOrder({
      cartId: cartId2,
      customerId: fx.customerId,
      addressId: fx.addressId,
      pointsToRedeem: balanceBefore,
      siteUrl: SITE_URL,
    });

    const [order2] = await db.select().from(orders).where(eq(orders.id, placed2.orderId));
    expect(order2?.pointsRedeemed).toBeGreaterThan(0);

    const [customerAfterRedeem] = await db.select().from(customers).where(eq(customers.id, fx.customerId));
    expect(customerAfterRedeem?.pointsBalanceCache).toBe(balanceBefore - order2!.pointsRedeemed);

    await cancelOrder(placed2.orderId, fx.customerId);

    const [customerAfterCancel] = await db.select().from(customers).where(eq(customers.id, fx.customerId));
    expect(customerAfterCancel?.pointsBalanceCache).toBe(balanceBefore); // refunded in full

    const [orderAfterCancel] = await db.select().from(orders).where(eq(orders.id, placed2.orderId));
    expect(orderAfterCancel?.status).toBe("cancelled");

    const [lotAfterCancel] = await db.select().from(lots).where(eq(lots.id, fx.lotId));
    expect(lotAfterCancel?.quantityReservedG).toBe(0); // hold released
  });
});

describe("multi-lot FEFO allocation", () => {
  it("splits one cart line across two harvest years and prices each half correctly", async () => {
    const [variety] = await db
      .insert(varieties)
      .values({ slug: "split-variety", nameFa: "برنج دو‌محموله", grainType: "long", isPublished: true })
      .returning();

    const oldPricePerKg = fromToman(500_000);
    const newPricePerKg = fromToman(600_000);
    const [oldLot] = await db
      .insert(lots)
      .values({
        varietyId: variety!.id,
        code: "SPLIT-1404-01",
        originProvince: "گیلان",
        originCity: "تالش",
        harvestYear: 1404,
        grade: "darajeh_yek",
        pricePerKgRial: oldPricePerKg,
        quantityOnHandG: kg(12), // 1 whole 10kg pack
        status: "active",
      })
      .returning();
    const [newLot] = await db
      .insert(lots)
      .values({
        varietyId: variety!.id,
        code: "SPLIT-1405-01",
        originProvince: "گیلان",
        originCity: "تالش",
        harvestYear: 1405,
        grade: "momtaz",
        pricePerKgRial: newPricePerKg,
        quantityOnHandG: kg(100),
        status: "active",
      })
      .returning();
    const { totalRial: oldPackPrice } = derivePrice({ pricePerKgRial: oldPricePerKg, packSizeG: kg(10) });
    const { totalRial: newPackPrice } = derivePrice({ pricePerKgRial: newPricePerKg, packSizeG: kg(10) });
    await db.insert(skus).values([
      { lotId: oldLot!.id, packSizeG: 10_000, priceRial: oldPackPrice, isActive: true },
      { lotId: newLot!.id, packSizeG: 10_000, priceRial: newPackPrice, isActive: true },
    ]);

    const [customer] = await db.insert(customers).values({ mobile: "09120000002" }).returning();
    const [address] = await db
      .insert(addresses)
      .values({
        customerId: customer!.id,
        recipientName: "مشتری دوم",
        recipientMobile: "09120000002",
        province: "تهران",
        city: "تهران",
        line1: "خیابان دوم",
      })
      .returning();

    const cartId = await seedCart(customer!.id, variety!.id, 10_000, 3); // needs 3 packs; old lot has 1
    const placed = await placeOrder({
      cartId,
      customerId: customer!.id,
      addressId: address!.id,
      pointsToRedeem: 0,
      siteUrl: SITE_URL,
    });

    const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, placed.orderId));
    expect(lines).toHaveLength(2); // split across both lots

    const oldLine = lines.find((l) => l.lotId === oldLot!.id);
    const newLine = lines.find((l) => l.lotId === newLot!.id);
    expect(oldLine).toMatchObject({ packs: 1, unitPriceRial: oldPackPrice });
    expect(newLine).toMatchObject({ packs: 2, unitPriceRial: newPackPrice });

    const [orderRow] = await db.select().from(orders).where(eq(orders.id, placed.orderId));
    expect(orderRow?.subtotalRial).toBe(oldPackPrice + newPackPrice * 2);
  });
});

describe("non-blocking telegram delivery", () => {
  it("returns payment redirect without awaiting slow Telegram HTTP delivery", async () => {
    const fx = await seedFixture();
    await db.insert(storeSettings).values({
      id: "default",
      telegramNotifyEnabled: true,
      telegramNotifyOnNewOrder: true,
      telegramBotToken: "123456:TEST_TOKEN",
      telegramChatId: "999999",
    });
    invalidateSettingsCache();

    let telegramSettled = false;
    let releaseTelegram!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseTelegram = () => {
        telegramSettled = true;
        resolve();
      };
    });
    const fetchSpy = vi.fn(async () => {
      await gate;
      return { ok: true, json: async () => ({ ok: true }) };
    });
    vi.stubGlobal("fetch", fetchSpy);

    try {
      const cartId = await seedCart(fx.customerId, fx.varietyId, 1000, 1);
      const placed = await placeOrder({
        cartId,
        customerId: fx.customerId,
        addressId: fx.addressId,
        pointsToRedeem: 0,
        siteUrl: SITE_URL,
      });

      expect(placed.redirectUrl).toContain("/pay/fake/");
      expect(telegramSettled).toBe(false);
    } finally {
      releaseTelegram();
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1), { timeout: 2000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 20));
      vi.unstubAllGlobals();
    }
  });
});
