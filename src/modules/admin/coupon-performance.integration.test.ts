import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, type Transaction } from "../../db/client";
import { orders, returnRequests } from "../../db/schema/index";
import { getCouponPerformance } from "./coupon-performance";

const now = new Date("2026-10-26T08:00:00.000Z");
const day = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(now.getTime() - days * day);

/** Real query execution on connection-local copies; no shared-table resets. */
async function isolatedTables(tx: Transaction) {
  for (const table of ["orders", "return_requests"]) {
    await tx.execute(sql.raw(`CREATE TEMP TABLE "${table}" (LIKE public."${table}" INCLUDING ALL) ON COMMIT DROP`));
  }
}

async function order(tx: Transaction, overrides: Partial<typeof orders.$inferInsert>) {
  const [row] = await tx.insert(orders).values({
    orderNumber: randomUUID().slice(0, 16), customerId: randomUUID(),
    shipRecipientName: "آزمایش گزارش", shipRecipientMobile: "09120000000",
    shipProvince: "گیلان", shipCity: "رشت", shipLine1: "نشانی آزمایشی",
    subtotalRial: 1_000_000, discountRial: 100_000, shippingFeeRial: 50_000,
    totalRial: 950_000, totalWeightG: 1000, status: "paid", paidAt: ago(30),
    ...overrides,
  }).returning();
  return row!;
}

describe("coupon sales and post-guarantee reporting", () => {
  it("batches coupons and reports retained merchandise after discounts without shipping", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const first = randomUUID(), second = randomUUID(), unused = randomUUID();
      await order(tx, { couponId: first, status: "fulfilled", fulfilledAt: ago(12) });
      await order(tx, { couponId: first, subtotalRial: 2_000_000, discountRial: 300_000, totalRial: 1_750_000 });
      await order(tx, { couponId: second, subtotalRial: 800_000, discountRial: 0, totalRial: 850_000 });
      const result = await getCouponPerformance([first, second, unused, first], now, tx);
      expect(result[first]).toEqual({ paidOrderCount: 2, paidMerchandiseRial: 2_600_000, eligibleOrderCount: 1, eligibleMerchandiseRial: 900_000 });
      expect(result[second]).toEqual({ paidOrderCount: 1, paidMerchandiseRial: 800_000, eligibleOrderCount: 0, eligibleMerchandiseRial: 0 });
      expect(result[unused]).toEqual({ paidOrderCount: 0, paidMerchandiseRial: 0, eligibleOrderCount: 0, eligibleMerchandiseRial: 0 });
    });
  });

  it("does not count attempts, cancelled/returned orders or an unconfirmed paid status as retained sales", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const couponId = randomUUID();
      await order(tx, { couponId, status: "pending_payment", paidAt: null });
      await order(tx, { couponId, status: "payment_failed", paidAt: null });
      await order(tx, { couponId, status: "cancelled" });
      await order(tx, { couponId, status: "returned", fulfilledAt: ago(15) });
      await order(tx, { couponId, status: "fulfilled", paidAt: null, fulfilledAt: ago(15) });
      expect((await getCouponPerformance([couponId], now, tx))[couponId]).toEqual({
        paidOrderCount: 0, paidMerchandiseRial: 0, eligibleOrderCount: 0, eligibleMerchandiseRial: 0,
      });
    });
  });

  it("preserves financial sales evidence when an order is soft-deleted from management lists", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const couponId = randomUUID();
      await order(tx, { couponId, status: "fulfilled", fulfilledAt: ago(15), deletedAt: now });
      expect((await getCouponPerformance([couponId], now, tx))[couponId]).toEqual({
        paidOrderCount: 1, paidMerchandiseRial: 900_000, eligibleOrderCount: 1, eligibleMerchandiseRial: 900_000,
      });
    });
  });

  it("requires confirmed receipt and the completed return window, including its exact deadline", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const couponId = randomUUID();
      await order(tx, { couponId, status: "fulfilled", shippedAt: ago(20), fulfilledAt: null });
      await order(tx, { couponId, status: "fulfilled", fulfilledAt: ago(9) });
      await order(tx, { couponId, status: "fulfilled", fulfilledAt: ago(10) });
      await order(tx, { couponId, status: "fulfilled", fulfilledAt: new Date(ago(10).getTime() - 1) });
      expect((await getCouponPerformance([couponId], now, tx))[couponId]).toEqual({
        paidOrderCount: 4, paidMerchandiseRial: 3_600_000, eligibleOrderCount: 1, eligibleMerchandiseRial: 900_000,
      });
    });
  });

  it("blocks open, approved and completed returns even if hidden, while resolved rejection can qualify", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const couponId = randomUUID();
      for (const status of ["requested", "approved", "completed", "rejected"] as const) {
        const purchase = await order(tx, { couponId, status: "fulfilled", fulfilledAt: ago(12) });
        await tx.insert(returnRequests).values({
          orderId: purchase.id, customerId: purchase.customerId, reason: "آزمایش مرجوعی",
          status, resolvedAt: status === "requested" ? null : ago(11),
          deletedAt: status === "completed" ? now : null,
        });
      }
      expect((await getCouponPerformance([couponId], now, tx))[couponId]).toEqual({
        paidOrderCount: 4, paidMerchandiseRial: 3_600_000, eligibleOrderCount: 1, eligibleMerchandiseRial: 900_000,
      });
    });
  });

  it("does not multiply sales when an order has multiple rejected return records", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const couponId = randomUUID();
      const purchase = await order(tx, { couponId, status: "fulfilled", fulfilledAt: ago(12) });
      await tx.insert(returnRequests).values([1, 2].map(() => ({
        orderId: purchase.id, customerId: purchase.customerId, reason: "ردشده",
        status: "rejected" as const, resolvedAt: ago(11),
      })));
      expect((await getCouponPerformance([couponId], now, tx))[couponId]).toEqual({
        paidOrderCount: 1, paidMerchandiseRial: 900_000, eligibleOrderCount: 1, eligibleMerchandiseRial: 900_000,
      });
    });
  });

  it("refuses an aggregate that cannot be represented exactly as an integer rial amount", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const couponId = randomUUID();
      for (let index = 0; index < 2; index++) {
        await order(tx, { couponId, subtotalRial: Number.MAX_SAFE_INTEGER, discountRial: 0, shippingFeeRial: 0, totalRial: Number.MAX_SAFE_INTEGER });
      }
      await expect(getCouponPerformance([couponId], now, tx)).rejects.toThrow(RangeError);
    });
  });

  it("returns an empty report without issuing a query and refuses an invalid timestamp", async () => {
    const reader = { select: () => { throw new Error("a query was not expected"); } } as unknown as Pick<typeof db, "select">;
    expect(await getCouponPerformance([], now, reader)).toEqual({});
    await expect(getCouponPerformance([randomUUID()], new Date("invalid"), reader)).rejects.toThrow(RangeError);
  });
});
