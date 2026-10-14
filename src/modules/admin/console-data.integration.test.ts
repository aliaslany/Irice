import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { adminAuditLogs, customers, lots, loyaltyLedger, orderLines, orders, payments, returnRequests, stockMovements, varieties } from "../../db/schema/index";
import { LEGACY_ADMIN, createAdminAccount } from "./accounts";
import type { AdminIdentity } from "./access";
import { createConsoleVariety, fulfillConsoleOrder, getConsoleRecord, listConsoleRecords, resolveConsoleReturn, updateConsoleRecord } from "./console-data";
import { listOptions } from "./console-validation";
import { requestReturn } from "../returns/returns";
import { attachCertificateToLot } from "./operations";

async function resetDb() {
  await db.execute(`truncate table admin_audit_logs, admin_login_attempts, admin_users, loyalty_ledger, return_requests,
    order_lines, orders, stock_movements, lot_certificates, customers, lots, varieties restart identity cascade`);
}
beforeEach(resetDb);
afterAll(resetDb);

async function fixture() {
  const [variety] = await db.insert(varieties).values({ slug: "console-test", nameFa: "برنج آزمایشی", grainType: "long" }).returning();
  const [lot] = await db.insert(lots).values({ varietyId: variety!.id, code: "CONSOLE-TEST", originProvince: "گیلان", originCity: "رشت", harvestYear: 1405, grade: "momtaz", pricePerKgRial: 100_000, costPerKgRial: 90_000, notes: "private-cost-note", quantityOnHandG: 90_000, status: "active" }).returning();
  const [customer] = await db.insert(customers).values({ mobile: "09120000088", pointsBalanceCache: 30 }).returning();
  const [order] = await db.insert(orders).values({ orderNumber: "IR-CONSOLE", customerId: customer!.id, shipRecipientName: "آزمایشی", shipRecipientMobile: customer!.mobile, shipProvince: "گیلان", shipCity: "رشت", shipLine1: "نشانی آزمایشی", status: "fulfilled", subtotalRial: 1_000_000, shippingFeeRial: 0, totalRial: 1_000_000, totalWeightG: 10_000, pointsEarned: 30, paidAt: new Date(), fulfilledAt: new Date() }).returning();
  await db.insert(orderLines).values({ orderId: order!.id, varietyId: variety!.id, lotId: lot!.id, packSizeG: 10_000, packs: 1, unitPriceRial: 1_000_000, lineTotalRial: 1_000_000, lineWeightG: 10_000 });
  return { variety: variety!, lot: lot!, customer: customer!, order: order! };
}
const missingActor: AdminIdentity = { id: randomUUID(), name: "حساب حذف‌شده", role: "admin" };

describe("administrator console domain writes and audit", () => {
  it("stores safe unpublished defaults and atomically audits content publication", async () => {
    const product = await createConsoleVariety({ slug: "new-rice", nameFa: "برنج تازه", grainType: "long" }, LEGACY_ADMIN);
    expect(product.isPublished).toBe(false);
    expect(product.attributes).toEqual({});
    await updateConsoleRecord("varieties", product.id, { isPublished: true }, LEGACY_ADMIN);
    const logs = await db.select().from(adminAuditLogs);
    expect(logs.map((row) => row.action)).toEqual(["create", "edit"]);
    expect(logs[1]?.details).toMatchObject({ wasPublished: false, isPublished: true });
  });

  it("rolls back a product publication when its audit write cannot persist", async () => {
    const fx = await fixture();
    await expect(updateConsoleRecord("varieties", fx.variety.id, { isPublished: true }, missingActor)).rejects.toThrow();
    const [after] = await db.select().from(varieties).where(eq(varieties.id, fx.variety.id));
    expect(after?.isPublished).toBe(false);
    expect(await db.select().from(adminAuditLogs)).toHaveLength(0);
  });

  it("uses the paid-only fulfillment transition and commits actor identity with it", async () => {
    const fx = await fixture();
    const staff = await createAdminAccount({ email: "shipping@example.test", name: "ارسال", role: "orders", password: "disposable-test-password" }, LEGACY_ADMIN);
    const actor: AdminIdentity = { id: staff.id, name: staff.name, role: staff.role };
    await db.update(orders).set({ status: "paid", fulfilledAt: null }).where(eq(orders.id, fx.order.id));
    const result = await fulfillConsoleOrder(fx.order.id, actor);
    expect(result.status).toBe("fulfilled");
    const logs = await db.select().from(adminAuditLogs).where(eq(adminAuditLogs.resource, "orders"));
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ actorId: staff.id, action: "fulfill", recordId: fx.order.id });
    await expect(fulfillConsoleOrder(fx.order.id, actor)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("rolls back return stock, loyalty and status together if audit persistence fails", async () => {
    const fx = await fixture();
    const request = await requestReturn({ orderId: fx.order.id, customerId: fx.customer.id, reason: "آزمایشی" });
    await expect(resolveConsoleReturn(request.id, "approve", "تأیید", missingActor)).rejects.toThrow();
    const [lot] = await db.select().from(lots).where(eq(lots.id, fx.lot.id));
    const [customer] = await db.select().from(customers).where(eq(customers.id, fx.customer.id));
    const [order] = await db.select().from(orders).where(eq(orders.id, fx.order.id));
    const [requestAfter] = await db.select().from(returnRequests).where(eq(returnRequests.id, request.id));
    expect(lot?.quantityOnHandG).toBe(90_000);
    expect(customer?.pointsBalanceCache).toBe(30);
    expect(order?.status).toBe("fulfilled");
    expect(requestAfter?.status).toBe("requested");
    expect(await db.select().from(stockMovements)).toHaveLength(0);
    expect(await db.select().from(loyaltyLedger)).toHaveLength(0);
    await resolveConsoleReturn(request.id, "approve", "تأیید", LEGACY_ADMIN);
    const [audit] = await db.select().from(adminAuditLogs);
    expect(audit).toMatchObject({ resource: "returns", action: "approve", recordId: request.id, details: { gatewayRefundIssued: false } });
  });

  it("keeps a return requested if rejection auditing fails", async () => {
    const fx = await fixture();
    const request = await requestReturn({ orderId: fx.order.id, customerId: fx.customer.id, reason: "آزمایشی" });
    await expect(resolveConsoleReturn(request.id, "reject", "رد", missingActor)).rejects.toThrow();
    const [after] = await db.select().from(returnRequests).where(eq(returnRequests.id, request.id));
    expect(after?.status).toBe("requested");
    expect(after?.resolvedAt).toBeNull();
  });

  it("audits the legacy certificate helper atomically and enforces its staff permission", async () => {
    const fx = await fixture();
    const input = { lotCode: fx.lot.code, kind: "origin" as const, issuer: "آزمایشی", issuedAt: new Date(), fileUrl: "/certificates/file/test.pdf" };
    await expect(attachCertificateToLot(input, { ...LEGACY_ADMIN, role: "orders" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const certificate = await attachCertificateToLot(input, LEGACY_ADMIN);
    const [audit] = await db.select().from(adminAuditLogs);
    expect(audit).toMatchObject({ resource: "certificates", action: "create", recordId: certificate.id });
  });
});

describe("administrator console safe record projections", () => {
  it("hides raw gateway errors in both show and list without altering payment evidence", async () => {
    const fx = await fixture();
    const rawPayload = 'gateway error merchant_id=private-merchant-secret';
    const [payment] = await db.insert(payments).values({ orderId: fx.order.id, provider: "zarinpal", authority: "TEST-AUTHORITY", status: "failed", amountRial: fx.order.totalRial, failureReason: rawPayload }).returning();
    const record = await getConsoleRecord("payments", payment!.id);
    const rows = await listConsoleRecords("payments", listOptions(new URL("https://azdast.ir/api/admin/payments"), "payments"));
    expect(record.failureReason).toBe("پرداخت توسط درگاه تأیید نشد.");
    expect(JSON.stringify(rows)).not.toContain("private-merchant-secret");
    const [stored] = await db.select().from(payments).where(eq(payments.id, payment!.id));
    expect(stored?.failureReason).toBe(rawPayload);
  });

  it("excludes credential/session fields, customer loyalty internals and cost notes from show/list", async () => {
    const fx = await fixture();
    const admin = await createAdminAccount({ email: "admin@example.test", name: "مدیر", role: "admin", password: "disposable-test-password" }, LEGACY_ADMIN);
    const account = await getConsoleRecord("users", admin.id);
    expect(Object.keys(account).sort()).toEqual(["createdAt", "email", "id", "isActive", "name", "role", "updatedAt"].sort());
    const customer = await getConsoleRecord("customers", fx.customer.id);
    expect(Object.keys(customer).sort()).toEqual(["createdAt", "displayName", "id", "mobile"].sort());
    const lot = await getConsoleRecord("lots", fx.lot.id);
    expect(lot).not.toHaveProperty("costPerKgRial");
    expect(lot).not.toHaveProperty("notes");
    expect(lot.quantityAvailableG).toBe(90_000);
    const rows = await listConsoleRecords("users", listOptions(new URL("https://azdast.ir/api/admin/users"), "users"));
    expect(JSON.stringify(rows)).not.toMatch(/passwordHash|sessionVersion|scrypt/);
  });
});
