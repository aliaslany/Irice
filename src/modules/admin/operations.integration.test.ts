import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db/client";
import { addresses, adminAuditLogs, customers, lotCertificates, lots, orders, shippingMethods, varieties } from "../../db/schema/index";
import { DomainError } from "../../globals/errors";
import { fromToman } from "../../globals/money";
import { kg } from "../../globals/weight";
import { attachCertificateToLot, listOrdersAwaitingFulfillment, markOrderDelivered, markOrderFulfilled } from "./operations";
import { checkReturnEligibility } from "../returns/eligibility";
import * as sms from "../identity/sms";

const actor = { id: "legacy", name: "مدیر آزمایشی", role: "admin" as const };

async function resetDb(): Promise<void> {
  await db.execute(
    `truncate table admin_audit_logs, lot_certificates, orders, addresses, customers, lots, varieties restart identity cascade`,
  );
}

beforeEach(resetDb);
afterAll(resetDb);

async function seedLot() {
  const [variety] = await db
    .insert(varieties)
    .values({ slug: "verify-admin", nameFa: "برنج آزمایشی", grainType: "long", isPublished: true })
    .returning();
  const [lot] = await db
    .insert(lots)
    .values({
      varietyId: variety!.id,
      code: `ADM-${randomUUID().slice(0, 8)}`,
      originProvince: "گیلان",
      originCity: "تالش",
      harvestYear: 1405,
      grade: "momtaz",
      pricePerKgRial: fromToman(600_000),
      quantityOnHandG: kg(100),
      status: "active",
    })
    .returning();
  return lot!;
}

async function seedPaidOrder() {
  const [customer] = await db.insert(customers).values({ mobile: "09120000070" }).returning();
  const [address] = await db
    .insert(addresses)
    .values({
      customerId: customer!.id,
      recipientName: "x",
      recipientMobile: "09120000070",
      province: "گیلان",
      city: "رشت",
      line1: "x",
    })
    .returning();
  const [order] = await db
    .insert(orders)
    .values({
      orderNumber: `IR-ADM${randomUUID().slice(0, 4).toUpperCase()}`,
      customerId: customer!.id,
      addressId: address!.id,
      shipRecipientName: "x",
      shipRecipientMobile: "09120000070",
      shipProvince: "گیلان",
      shipCity: "رشت",
      shipLine1: "x",
      status: "paid",
      subtotalRial: fromToman(1_000_000),
      shippingFeeRial: 0,
      totalRial: fromToman(1_000_000),
      totalWeightG: kg(5),
      paidAt: new Date(),
    })
    .returning();
  return order!;
}

describe("attachCertificateToLot()", () => {
  it("attaches a certificate by lot code", async () => {
    const lot = await seedLot();
    const cert = await attachCertificateToLot({
      lotCode: lot.code,
      kind: "lab_analysis",
      issuer: "آزمایشگاه کنترل کیفیت",
      referenceNo: "REF-1",
      issuedAt: new Date(),
      fileUrl: "/uploads/certificates/test.pdf",
    });
    const rows = await db.select().from(lotCertificates).where(eq(lotCertificates.lotId, lot.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(cert.id);
  });

  it("refuses an unknown lot code", async () => {
    await expect(
      attachCertificateToLot({
        lotCode: "NO-SUCH-LOT",
        kind: "lab_analysis",
        issuer: "x",
        issuedAt: new Date(),
        fileUrl: "/uploads/certificates/test.pdf",
      }),
    ).rejects.toThrow(DomainError);
  });
});

describe("markOrderFulfilled()", () => {
  it("records dispatch without starting the delivery guarantee", async () => {
    const order = await seedPaidOrder();
    await markOrderFulfilled(order.id);
    const [after] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(after?.status).toBe("fulfilled");
    expect(after?.shippedAt).not.toBeNull();
    expect(after?.fulfilledAt).toBeNull();
    expect(checkReturnEligibility(after!, false).eligible).toBe(false);
  });

  it("refuses to fulfil an order that isn't paid", async () => {
    const order = await seedPaidOrder();
    await db.update(orders).set({ status: "cancelled" }).where(eq(orders.id, order.id));
    await expect(markOrderFulfilled(order.id)).rejects.toThrow(DomainError);
  });

  it("no longer appears in the awaiting-fulfillment worklist once fulfilled", async () => {
    const order = await seedPaidOrder();
    expect((await listOrdersAwaitingFulfillment()).map((o) => o.id)).toContain(order.id);
    await markOrderFulfilled(order.id);
    expect((await listOrdersAwaitingFulfillment()).map((o) => o.id)).not.toContain(order.id);
  });

  it("uses an administrator's configured shipping title for the notification", async () => {
    const order = await seedPaidOrder();
    const code = `custom-${randomUUID().slice(0, 8)}`;
    const notification = vi.spyOn(sms, "notifyOrderShipped").mockResolvedValue();
    await db.insert(shippingMethods).values({
      code, titleFa: "حمل اختصاصی فروشگاه", subtitleFa: "ارسال ویژه", badgeFa: "ویژه", estimatedDays: "۲ روز",
    });
    try {
      await markOrderFulfilled(order.id, undefined, { shippingMethod: code, shippingTrackingCode: "TEST-TRACK" });
      expect(notification).toHaveBeenCalledWith(expect.objectContaining({ shippingMethodTitle: "حمل اختصاصی فروشگاه", trackingCode: "TEST-TRACK" }));
    } finally {
      notification.mockRestore();
      await db.delete(shippingMethods).where(eq(shippingMethods.code, code));
    }
  });
});

describe("markOrderDelivered()", () => {
  it("starts ten full days of guarantee after receipt, regardless of transit time", async () => {
    const order = await seedPaidOrder();
    const shippedAt = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    await db.update(orders).set({ status: "fulfilled", shippedAt, fulfilledAt: null }).where(eq(orders.id, order.id));
    const beforeConfirmation = Date.now();

    await markOrderDelivered(order.id, actor);
    const [after] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(after?.shippedAt).toEqual(shippedAt);
    expect(after?.fulfilledAt?.getTime()).toBeGreaterThanOrEqual(beforeConfirmation);
    const nineDaysAfterDelivery = new Date(after!.fulfilledAt!.getTime() + 9 * 24 * 60 * 60 * 1000);
    expect(checkReturnEligibility(after!, false, nineDaysAfterDelivery).eligible).toBe(true);
  });

  it("does not extend the window or duplicate audit records on repeat confirmation", async () => {
    const order = await seedPaidOrder();
    await db.update(orders).set({ status: "fulfilled", shippedAt: new Date(), fulfilledAt: null }).where(eq(orders.id, order.id));
    await markOrderDelivered(order.id, actor);
    const [first] = await db.select().from(orders).where(eq(orders.id, order.id));
    await markOrderDelivered(order.id, actor);
    const [second] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(second?.fulfilledAt).toEqual(first?.fulfilledAt);
    const audits = await db.select().from(adminAuditLogs).where(eq(adminAuditLogs.recordId, order.id));
    expect(audits).toHaveLength(1);
    expect(audits[0]?.action).toBe("delivered");
  });

  it("rejects delivery of unpaid or undispatched orders", async () => {
    const order = await seedPaidOrder();
    await expect(markOrderDelivered(order.id, actor)).rejects.toMatchObject({ code: "CONFLICT" });
    await db.update(orders).set({ status: "fulfilled", shippedAt: null }).where(eq(orders.id, order.id));
    await expect(markOrderDelivered(order.id, actor)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("checks fulfillment permission before changing the delivery timestamp", async () => {
    const order = await seedPaidOrder();
    await db.update(orders).set({ status: "fulfilled", shippedAt: new Date() }).where(eq(orders.id, order.id));
    await expect(markOrderDelivered(order.id, { ...actor, role: "content" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const [after] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(after?.fulfilledAt).toBeNull();
  });
});
