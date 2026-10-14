import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "../../db/client";
import {
  adminAuditLogs, adminUsers, customers, lots, orderLines, orders, payments, returnRequests, reviews, skus, varieties,
} from "../../db/schema/index";
import { DomainError, isPostgresUniqueViolation } from "../../globals/errors";
import { loadEnv } from "../../globals/config";
import { verifyPayment } from "../checkout/checkout";
import { approveReturn, rejectReturn } from "../returns/returns";
import { assertAdminPermission, type AdminIdentity } from "./access";
import { recordAdminAudit } from "./audit";
import { markOrderFulfilled } from "./operations";
import { validated, createVarietySchema, updateVarietySchema, updateReviewSchema, validateFilterEnums, type ConsoleListOptions, type ConsoleResource } from "./console-validation";

interface ResourceQuery {
  table: PgTable;
  fields: Record<string, AnyPgColumn | SQL>;
  columns: Record<string, AnyPgColumn>;
  search: AnyPgColumn[];
  join?: { table: PgTable; on: SQL };
}

function resourceQuery(resource: ConsoleResource): ResourceQuery {
  switch (resource) {
    case "varieties": return { table: varieties, fields: getTableColumns(varieties), columns: getTableColumns(varieties), search: [varieties.nameFa, varieties.nameEn, varieties.slug] };
    case "lots": {
      const { costPerKgRial: _cost, notes: _notes, ...fields } = getTableColumns(lots);
      return { table: lots, fields: { ...fields, varietyNameFa: varieties.nameFa, quantityAvailableG: sql<number>`${lots.quantityOnHandG} - ${lots.quantityReservedG}`.mapWith(Number) }, columns: getTableColumns(lots), search: [lots.code, varieties.nameFa, lots.originCity], join: { table: varieties, on: eq(lots.varietyId, varieties.id) } };
    }
    case "skus": return { table: skus, fields: { ...getTableColumns(skus), lotCode: lots.code }, columns: getTableColumns(skus), search: [skus.barcode, lots.code], join: { table: lots, on: eq(skus.lotId, lots.id) } };
    case "orders": return { table: orders, fields: { ...getTableColumns(orders), customerName: customers.displayName, customerMobile: customers.mobile }, columns: getTableColumns(orders), search: [orders.orderNumber, orders.shipRecipientName, orders.shipRecipientMobile], join: { table: customers, on: eq(orders.customerId, customers.id) } };
    case "payments": {
      // Provider error text can contain raw gateway payloads. Keep it in storage,
      // but expose only a safe status explanation to the browser.
      const { failureReason: _gatewayPayload, ...fields } = getTableColumns(payments);
      return { table: payments, fields: { ...fields, failureReason: sql<string | null>`case when ${payments.status} = 'failed' then 'پرداخت توسط درگاه تأیید نشد.' else null end`, orderNumber: orders.orderNumber }, columns: getTableColumns(payments), search: [payments.authority, payments.refId, orders.orderNumber], join: { table: orders, on: eq(payments.orderId, orders.id) } };
    }
    case "customers": {
      const fields = { id: customers.id, mobile: customers.mobile, displayName: customers.displayName, createdAt: customers.createdAt };
      return { table: customers, fields, columns: fields, search: [customers.mobile, customers.displayName] };
    }
    case "reviews": return { table: reviews, fields: { ...getTableColumns(reviews), varietyNameFa: varieties.nameFa }, columns: getTableColumns(reviews), search: [reviews.comment, varieties.nameFa], join: { table: varieties, on: eq(reviews.varietyId, varieties.id) } };
    case "returns": return { table: returnRequests, fields: { ...getTableColumns(returnRequests), orderNumber: orders.orderNumber }, columns: getTableColumns(returnRequests), search: [returnRequests.reason, orders.orderNumber], join: { table: orders, on: eq(returnRequests.orderId, orders.id) } };
    case "users": {
      const fields = { id: adminUsers.id, email: adminUsers.email, name: adminUsers.name, role: adminUsers.role, isActive: adminUsers.isActive, createdAt: adminUsers.createdAt, updatedAt: adminUsers.updatedAt };
      return { table: adminUsers, fields, columns: fields, search: [adminUsers.name, adminUsers.email] };
    }
    case "auditLogs": return { table: adminAuditLogs, fields: getTableColumns(adminAuditLogs), columns: getTableColumns(adminAuditLogs), search: [adminAuditLogs.actorName, adminAuditLogs.action, adminAuditLogs.resource, adminAuditLogs.recordId] };
  }
}

function whereFilter(config: ResourceQuery, filter: Record<string, unknown>): SQL | undefined {
  const predicates: SQL[] = [];
  for (const [field, value] of Object.entries(filter)) {
    if (field === "q") {
      const query = `%${String(value).replace(/[\\%_]/g, "\\$&")}%`;
      const predicate = or(...config.search.map((column) => ilike(column, query)));
      if (predicate) predicates.push(predicate);
    } else if (field === "ids") {
      const id = config.columns.id;
      if (!id) throw new DomainError("VALIDATION");
      predicates.push((value as string[]).length ? inArray(id, value as string[]) : sql`false`);
    } else {
      const column = config.columns[field];
      if (!column) throw new DomainError("VALIDATION");
      predicates.push(eq(column, value));
    }
  }
  return and(...predicates);
}

export async function listConsoleRecords(resource: ConsoleResource, options: ConsoleListOptions) {
  const config = resourceQuery(resource);
  validateFilterEnums(resource, options.filter);
  const where = whereFilter(config, options.filter);
  const sortColumn = config.columns[options.sort];
  const idColumn = config.columns.id;
  if (!sortColumn || !idColumn) throw new DomainError("VALIDATION");
  const query = db.select(config.fields).from(config.table).$dynamic();
  const countQuery = db.select({ total: count() }).from(config.table).$dynamic();
  if (config.join) {
    // Explicit selected fields retain the flat record shape through this join.
    query.leftJoin(config.join.table, config.join.on);
    countQuery.leftJoin(config.join.table, config.join.on);
  }
  const [data, totals] = await Promise.all([
    query.where(where).orderBy(options.order === "ASC" ? asc(sortColumn) : desc(sortColumn), asc(idColumn)).limit(options.perPage).offset((options.page - 1) * options.perPage),
    countQuery.where(where),
  ]);
  return { data, total: totals[0]?.total ?? 0 };
}

export async function getConsoleRecord(resource: ConsoleResource, id: string): Promise<Record<string, unknown>> {
  const config = resourceQuery(resource);
  const idColumn = config.columns.id;
  if (!idColumn) throw new DomainError("NOT_FOUND");
  const query = db.select(config.fields).from(config.table).$dynamic();
  if (config.join) query.leftJoin(config.join.table, config.join.on);
  const [record] = await query.where(eq(idColumn, id)).limit(1);
  if (!record) throw new DomainError("NOT_FOUND");
  if (resource === "orders") {
    const lines = await db.select({
      ...getTableColumns(orderLines), varietyNameFa: varieties.nameFa, lotCode: lots.code,
    }).from(orderLines).leftJoin(varieties, eq(orderLines.varietyId, varieties.id)).leftJoin(lots, eq(orderLines.lotId, lots.id)).where(eq(orderLines.orderId, id)).orderBy(orderLines.id).limit(500);
    return { ...record, lines };
  }
  return record;
}

export async function createConsoleVariety(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "varieties", "create");
  const value = validated(createVarietySchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(varieties).values({
        slug: value.slug, nameFa: value.nameFa, nameEn: value.nameEn ?? null, grainType: value.grainType,
        isImported: value.isImported ?? false, summaryFa: value.summaryFa ?? null, descriptionFa: value.descriptionFa ?? null,
        attributes: value.attributes ?? {}, heroImageUrl: value.heroImageUrl ?? null, sortOrder: value.sortOrder ?? 0, isPublished: value.isPublished ?? false,
      }).returning();
      if (!record) throw new Error("Variety creation failed");
      await recordAdminAudit(tx, actor, "varieties", "create", record.id, { slug: record.slug, isPublished: record.isPublished });
      return record;
    });
  } catch (error) {
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function updateConsoleRecord(resource: ConsoleResource, id: string, input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, resource, "edit");
  if (resource !== "varieties" && resource !== "reviews") throw new DomainError("FORBIDDEN");
  try {
    return await db.transaction(async (tx) => {
      if (resource === "varieties") {
        const value = validated(updateVarietySchema, input);
        const [before] = await tx.select().from(varieties).where(eq(varieties.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const [after] = await tx.update(varieties).set({ ...value, updatedAt: new Date() }).where(eq(varieties.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { fields: Object.keys(value), wasPublished: before.isPublished, isPublished: after.isPublished });
        return after;
      }
      const value = validated(updateReviewSchema, input);
      const [before] = await tx.select().from(reviews).where(eq(reviews.id, id)).for("update");
      if (!before) throw new DomainError("NOT_FOUND");
      const [after] = await tx.update(reviews).set(value).where(eq(reviews.id, id)).returning();
      if (!after) throw new DomainError("NOT_FOUND");
      await recordAdminAudit(tx, actor, resource, "edit", id, { wasPublished: before.isPublished, isPublished: after.isPublished });
      return after;
    });
  } catch (error) {
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function fulfillConsoleOrder(id: string, actor: AdminIdentity) {
  await markOrderFulfilled(id, actor);
  return getConsoleRecord("orders", id);
}

export async function verifyConsolePayment(id: string, actor: AdminIdentity) {
  assertAdminPermission(actor, "payments", "verify");
  const [payment] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
  if (!payment) throw new DomainError("NOT_FOUND");
  const env = loadEnv();
  // The domain helper chooses the configured gateway: never permit it to turn a
  // real pending payment into a fake/sandbox success through the console.
  if (payment.provider !== "zarinpal" || !env.ZARINPAL_MERCHANT_ID || env.ZARINPAL_SANDBOX || payment.status !== "pending") throw new DomainError("CONFLICT");
  await verifyPayment(payment.authority, env.SITE_URL, async (tx, result) => {
    await recordAdminAudit(tx, actor, "payments", "verify", id, { success: result.success, orderId: result.orderId });
  });
  return getConsoleRecord("payments", id);
}

export async function resolveConsoleReturn(id: string, action: "approve" | "reject", resolutionNote: string | undefined, actor: AdminIdentity) {
  assertAdminPermission(actor, "returns", action);
  const audit = async (tx: Parameters<typeof recordAdminAudit>[0]) => {
    await recordAdminAudit(tx, actor, "returns", action, id, { gatewayRefundIssued: false });
  };
  if (action === "approve") await approveReturn(id, resolutionNote, audit);
  else await rejectReturn(id, resolutionNote ?? "", audit);
  return getConsoleRecord("returns", id);
}

export async function consoleDashboard(actor: AdminIdentity): Promise<Record<string, number>> {
  const metrics: Record<string, number> = {};
  const tasks: Promise<void>[] = [];
  const metric = (key: string, query: PromiseLike<{ value: number | string | null }[]>) => {
    tasks.push(Promise.resolve(query).then((rows) => { metrics[key] = Number(rows[0]?.value ?? 0); }));
  };
  if (actor.role === "admin" || actor.role === "finance") {
    // EXISTS counts an order once across multiple attempts, excludes fake and
    // returned/cancelled orders, and uses the Asia/Tehran calendar day.
    const todayPaid = and(
      inArray(orders.status, ["paid", "fulfilled"]),
      sql`(${orders.paidAt} at time zone 'Asia/Tehran')::date = (now() at time zone 'Asia/Tehran')::date`,
      sql`exists (select 1 from ${payments} where ${payments.orderId} = ${orders.id} and ${payments.provider} = 'zarinpal' and ${payments.status} = 'paid')`,
    );
    metric("revenueTodayRial", db.select({ value: sql<string>`coalesce(sum(${orders.totalRial}), 0)` }).from(orders).where(todayPaid));
    metric("paidOrdersToday", db.select({ value: count() }).from(orders).where(todayPaid));
    metric("failedPayments", db.select({ value: count() }).from(payments).where(and(eq(payments.provider, "zarinpal"), eq(payments.status, "failed"))));
    metric("pendingPayments", db.select({ value: count() }).from(payments).where(and(eq(payments.provider, "zarinpal"), eq(payments.status, "pending"))));
  }
  if (actor.role === "admin" || actor.role === "orders") {
    metric("pendingFulfillment", db.select({ value: count() }).from(orders).where(eq(orders.status, "paid")));
    metric("openReturns", db.select({ value: count() }).from(returnRequests).where(eq(returnRequests.status, "requested")));
    metric("totalCustomers", db.select({ value: count() }).from(customers));
  }
  if (actor.role === "admin" || actor.role === "content") {
    metric("activeLots", db.select({ value: count() }).from(lots).where(eq(lots.status, "active")));
    metric("lowInventoryLots", db.select({ value: count() }).from(lots).where(and(eq(lots.status, "active"), sql`${lots.quantityOnHandG} - ${lots.quantityReservedG} < 10000`)));
    metric("unpublishedVarieties", db.select({ value: count() }).from(varieties).where(eq(varieties.isPublished, false)));
    metric("unpublishedReviews", db.select({ value: count() }).from(reviews).where(eq(reviews.isPublished, false)));
  }
  await Promise.all(tasks);
  return metrics;
}
