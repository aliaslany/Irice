/**
 * Certificate and fulfilment operations shared by the management console
 * and the existing server-action forms. When an actor is supplied, enforce
 * that actor's role and record the mutation in the same transaction.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "../../db/client";
import { lotCertificates, lots, orders, shippingMethods, varieties, type LotCertificate } from "../../db/schema/index";
import { DomainError } from "../../globals/errors";
import { nextOrderStatus } from "../orders/lifecycle";
import { assertAdminPermission, type AdminIdentity } from "./access";
import { recordAdminAudit } from "./audit";

export interface AttachCertificateInput {
  lotCode: string;
  kind: "lab_analysis" | "origin" | "organic" | "health";
  issuer: string;
  referenceNo?: string;
  issuedAt: Date;
  fileUrl: string;
}

export async function attachCertificateToLot(input: AttachCertificateInput, actor?: AdminIdentity): Promise<LotCertificate> {
  if (actor) assertAdminPermission(actor, "certificates", "create");
  return db.transaction(async (tx) => {
    const [lot] = await tx.select({ id: lots.id }).from(lots).where(eq(lots.code, input.lotCode));
    if (!lot) throw new DomainError("NOT_FOUND", "no lot with this code", { lotCode: input.lotCode });

    const [created] = await tx
      .insert(lotCertificates)
      .values({
        lotId: lot.id,
        kind: input.kind,
        issuer: input.issuer,
        referenceNo: input.referenceNo,
        issuedAt: input.issuedAt,
        fileUrl: input.fileUrl,
        isPublic: true,
      })
      .returning();
    if (!created) throw new Error("failed to attach certificate");
    if (actor) await recordAdminAudit(tx, actor, "certificates", "create", created.id, { lotId: lot.id, kind: created.kind });
    return created;
  });
}

import { notifyOrderShipped } from "../identity/sms";

export interface FulfillOrderShippingDetails {
  shippingTrackingCode?: string | undefined;
  shippingMethod?: string | undefined;
  shippingMethodTitle?: string | undefined;
}

export async function markOrderFulfilled(
  orderId: string,
  actor?: AdminIdentity,
  shippingDetails?: FulfillOrderShippingDetails,
): Promise<void> {
  if (actor) assertAdminPermission(actor, "orders", "fulfill");
  const fulfilledOrder = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!order) throw new DomainError("NOT_FOUND", "order not found", { orderId });

    const nextStatus = nextOrderStatus(order.status as never, "fulfill");
    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      // Dispatch is not delivery. Start the customer's guarantee only when
      // receipt is confirmed through markOrderDelivered.
      fulfilledAt: null,
      updatedAt: new Date(),
    };
    if (shippingDetails?.shippingTrackingCode?.trim()) {
      updatePayload.shippingTrackingCode = shippingDetails.shippingTrackingCode.trim();
    }
    if (shippingDetails?.shippingMethod?.trim()) {
      updatePayload.shippingMethod = shippingDetails.shippingMethod.trim();
    }
    if (!order.shippedAt) {
      updatePayload.shippedAt = new Date();
    }

    const [updated] = await tx
      .update(orders)
      .set(updatePayload)
      .where(eq(orders.id, orderId))
      .returning();

    if (actor) {
      await recordAdminAudit(tx, actor, "orders", "fulfill", orderId, {
        previousStatus: order.status,
        status: nextStatus,
        shippingTrackingCode: updatePayload.shippingTrackingCode,
        shippingMethod: updatePayload.shippingMethod,
      });
    }

    return updated ?? order;
  });

  if (fulfilledOrder) {
    const methodCode = shippingDetails?.shippingMethod || fulfilledOrder.shippingMethod;
    // Retain access to a retired method's last configured title for an
    // existing shipment, rather than presenting unknown codes as Post.
    const [method] = methodCode
      ? await db.select({ titleFa: shippingMethods.titleFa }).from(shippingMethods)
        .where(eq(shippingMethods.code, methodCode)).limit(1)
      : [];
    const methodTitle = method?.titleFa || shippingDetails?.shippingMethodTitle || methodCode || "روش ارسال ثبت نشده";

    const trackingCode =
      shippingDetails?.shippingTrackingCode?.trim() ||
      fulfilledOrder.shippingTrackingCode ||
      undefined;

    await notifyOrderShipped({
      mobile: fulfilledOrder.shipRecipientMobile,
      recipientName: fulfilledOrder.shipRecipientName,
      orderNumber: fulfilledOrder.orderNumber,
      shippingMethodTitle: methodTitle,
      trackingCode,
    });
  }
}

/** Confirm actual receipt once; repeated confirmations never extend the guarantee. */
export async function markOrderDelivered(orderId: string, actor?: AdminIdentity): Promise<void> {
  if (actor) assertAdminPermission(actor, "orders", "fulfill");
  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!order || order.deletedAt) throw new DomainError("NOT_FOUND");
    if (order.status !== "fulfilled" || !order.shippedAt) {
      throw new DomainError("CONFLICT", "delivery requires a dispatched order");
    }
    if (order.fulfilledAt) return;

    const deliveredAt = new Date();
    await tx.update(orders).set({ fulfilledAt: deliveredAt, updatedAt: deliveredAt }).where(eq(orders.id, orderId));
    if (actor) {
      await recordAdminAudit(tx, actor, "orders", "delivered", orderId, { deliveredAt: deliveredAt.toISOString() });
    }
  });
}

/** Lot codes for the certificate-upload picker, newest first. */
export async function listLotsForAdmin(): Promise<{ code: string; varietyNameFa: string }[]> {
  const rows = await db
    .select({ code: lots.code, varietyNameFa: varieties.nameFa })
    .from(lots)
    .innerJoin(varieties, eq(lots.varietyId, varieties.id))
    .orderBy(desc(lots.createdAt));
  return rows;
}

/** Certificates attached so far, newest first — so the admin can see what's already on file. */
export async function listRecentCertificates(limit = 20) {
  return db
    .select({ certificate: lotCertificates, lotCode: lots.code })
    .from(lotCertificates)
    .innerJoin(lots, eq(lotCertificates.lotId, lots.id))
    .orderBy(desc(lotCertificates.createdAt))
    .limit(limit);
}

/** Paid orders not yet marked fulfilled — the admin worklist. */
export async function listOrdersAwaitingFulfillment() {
  return db
    .select()
    .from(orders)
    .where(and(eq(orders.status, "paid"), isNull(orders.fulfilledAt)))
    .orderBy(desc(orders.paidAt));
}
