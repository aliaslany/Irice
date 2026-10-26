import { and, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { db, type Database } from "../../db/client";
import { orders, returnRequests } from "../../db/schema/index";
import { RETURN_WINDOW_DAYS } from "../returns/eligibility";

export interface CouponPerformance {
  /** Settled orders that have not been cancelled or returned. */
  paidOrderCount: number;
  /** Net merchandise after all checkout discounts, excluding delivery, in rial. */
  paidMerchandiseRial: number;
  /** Retained orders whose confirmed delivery is past the return window. */
  eligibleOrderCount: number;
  /** A reporting basis only; no commission rate or payout is assumed. */
  eligibleMerchandiseRial: number;
}

const emptyPerformance = (): CouponPerformance => ({
  paidOrderCount: 0,
  paidMerchandiseRial: 0,
  eligibleOrderCount: 0,
  eligibleMerchandiseRial: 0,
});

function safeAggregate(value: string | number): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) {
    throw new RangeError("Coupon report total exceeds the supported integer range");
  }
  return result;
}

/**
 * Batch sales/commission eligibility summary for an already-authorized admin
 * coupon list. Counts actual paid orders, never the coupon's attempt counter.
 * Soft deletion does not undo a successful settlement. A return record also
 * blocks eligibility after soft deletion: hiding a financial record does not
 * undo a refund or resolve a customer's dispute.
 * The optional reader lets transaction-scoped callers use the same snapshot.
 */
export async function getCouponPerformance(
  couponIds: string[],
  now: Date = new Date(),
  reader: Pick<Database, "select"> = db,
): Promise<Record<string, CouponPerformance>> {
  const ids = [...new Set(couponIds)];
  const report = Object.fromEntries(ids.map((id) => [id, emptyPerformance()]));
  if (ids.length === 0) return report;
  if (!Number.isFinite(now.getTime())) throw new RangeError("A valid report timestamp is required");

  const deliveryCutoff = new Date(now.getTime() - RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const merchandise = sql`greatest(0, ${orders.subtotalRial} - ${orders.discountRial})`;
  const eligible = sql<boolean>`
    ${orders.status} = 'fulfilled'
    and ${orders.fulfilledAt} is not null
    and ${lt(orders.fulfilledAt, deliveryCutoff)}
    and not exists (
      select 1 from ${returnRequests}
      where ${returnRequests.orderId} = ${orders.id}
        and (${returnRequests.status} in ('requested', 'approved', 'completed')
          or ${returnRequests.resolvedAt} is null)
    )`;

  const rows = await reader.select({
    couponId: orders.couponId,
    paidOrderCount: sql<string>`count(*)`,
    paidMerchandiseRial: sql<string>`coalesce(sum(${merchandise}), 0)`,
    eligibleOrderCount: sql<string>`count(*) filter (where ${eligible})`,
    eligibleMerchandiseRial: sql<string>`coalesce(sum(${merchandise}) filter (where ${eligible}), 0)`,
  }).from(orders).where(and(
    inArray(orders.couponId, ids),
    isNotNull(orders.paidAt),
    inArray(orders.status, ["paid", "fulfilled"]),
  )).groupBy(orders.couponId);

  for (const row of rows) {
    if (!row.couponId) continue;
    report[row.couponId] = {
      paidOrderCount: safeAggregate(row.paidOrderCount),
      paidMerchandiseRial: safeAggregate(row.paidMerchandiseRial),
      eligibleOrderCount: safeAggregate(row.eligibleOrderCount),
      eligibleMerchandiseRial: safeAggregate(row.eligibleMerchandiseRial),
    };
  }
  return report;
}
