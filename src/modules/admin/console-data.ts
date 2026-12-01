import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db, type Transaction } from "../../db/client";
import {
  adminAuditLogs, adminUsers, customers, lots, orderLines, orders, payments, returnRequests, reviews, skus, stockMovements, varieties,
  homeGallery, packagingOptions, productBadges, coupons, pickupLocations, pickupLocationInventory, lotMedia, guideArticles,
  shippingMethods, shippingZones, bankAccounts, stockReservations, lotPriceHistory, storeSettings, wholesaleInquiries,
} from "../../db/schema/index";
import { DomainError, isPostgresUniqueViolation } from "../../globals/errors";
import { loadEnv } from "../../globals/config";
import { verifyPayment, settlePendingPayment, cancelOrder } from "../checkout/checkout";
import { syncMissingLotSkus } from "../catalog/packaging-sync";
import { getCouponPerformance } from "./coupon-performance";
import { approveReturn, rejectReturn } from "../returns/returns";
import { assertAdminPermission, type AdminIdentity } from "./access";
import { recordAdminAudit } from "./audit";
import { createManualOrder } from "./manual-order";
import { markOrderFulfilled, markOrderDelivered, type FulfillOrderShippingDetails } from "./operations";
import { notifyOrderPaid, notifyOrderPlaced, notifyOrderShipped, notifyOrderCancelled, notifyOrderSuspended } from "../identity/sms";
import { grams } from "../../globals/weight";
import { rial } from "../../globals/money";
import { derivePrice, roundToDisplayStep } from "../pricing/price";
import { invalidateSettingsCache } from "../settings/store-settings";
import {
  validated,
  ValidationErrorWithIssues,
  createBankAccountSchema,
  updateBankAccountSchema,
  createVarietySchema,
  updateVarietySchema,
  createLotSchema,
  updateLotSchema,
  createSkuSchema,
  updateSkuSchema,
  createOrderSchema,
  updateOrderSchema,
  createPaymentSchema,
  updatePaymentSchema,
  createCustomerSchema,
  updateCustomerSchema,
  createReviewSchema,
  updateReviewSchema,
  createReturnSchema,
  updateReturnSchema,
  createHomeGallerySchema,
  updateHomeGallerySchema,
  createPackagingOptionSchema,
  updatePackagingOptionSchema,
  createProductBadgeSchema,
  updateProductBadgeSchema,
  createCouponSchema,
  updateCouponSchema,
  createPickupLocationSchema,
  updatePickupLocationSchema,
  createGuideSchema,
  updateGuideSchema,
  createShippingMethodSchema,
  updateShippingMethodSchema,
  createShippingZoneSchema,
  updateShippingZoneSchema,
  updateWholesaleInquirySchema,
  updateStoreSettingsSchema,
  paymentVerificationActionSchema, digipayReconciliationSchema, emptyActionSchema,
  validateFilterEnums,
  uniqueViolationToValidationError,
  type ConsoleListOptions,
  type ConsoleResource,
} from "./console-validation";

interface ResourceQuery {
  table: PgTable;
  fields: Record<string, AnyPgColumn | SQL>;
  columns: Record<string, AnyPgColumn>;
  search: AnyPgColumn[];
  join?: { table: PgTable; on: SQL };
  joins?: Array<{ table: PgTable; on: SQL }>;
}

function resourceQuery(resource: ConsoleResource): ResourceQuery {
  switch (resource) {
    case "varieties":
      return {
        table: varieties,
        fields: getTableColumns(varieties),
        columns: getTableColumns(varieties),
        search: [varieties.nameFa, varieties.nameEn, varieties.slug],
      };
    case "lots": {
      const { costPerKgRial: _cost, notes: _notes, ...fields } = getTableColumns(lots);
      return {
        table: lots,
        fields: {
          ...fields,
          varietyNameFa: varieties.nameFa,
          quantityAvailableG: sql<number>`${lots.quantityOnHandG} - ${lots.quantityReservedG}`.mapWith(Number),
        },
        columns: getTableColumns(lots),
        search: [lots.code, varieties.nameFa, lots.originCity],
        join: { table: varieties, on: eq(lots.varietyId, varieties.id) },
      };
    }
    case "skus":
      return {
        table: skus,
        fields: { ...getTableColumns(skus), lotCode: lots.code, varietyNameFa: varieties.nameFa },
        columns: getTableColumns(skus),
        search: [skus.barcode, lots.code, varieties.nameFa],
        joins: [
          { table: lots, on: eq(skus.lotId, lots.id) },
          { table: varieties, on: eq(lots.varietyId, varieties.id) },
        ],
      };
    case "orders":
      return {
        table: orders,
        fields: { ...getTableColumns(orders), customerName: customers.displayName, customerMobile: customers.mobile },
        columns: getTableColumns(orders),
        search: [orders.orderNumber, orders.shipRecipientName, orders.shipRecipientMobile],
        join: { table: customers, on: eq(orders.customerId, customers.id) },
      };
    case "wholesale_inquiries":
      return {
        table: wholesaleInquiries,
        fields: getTableColumns(wholesaleInquiries),
        columns: getTableColumns(wholesaleInquiries),
        search: [wholesaleInquiries.varietyName, wholesaleInquiries.contactName, wholesaleInquiries.mobile, wholesaleInquiries.city],
      };
    case "payments": {
      const { failureReason: _gatewayPayload, ...fields } = getTableColumns(payments);
      return {
        table: payments,
        fields: {
          ...fields,
          failureReason: sql<string | null>`case when ${payments.status} = 'failed' then 'پرداخت توسط درگاه تأیید نشد.' else null end`,
          orderNumber: orders.orderNumber,
        },
        columns: getTableColumns(payments),
        search: [payments.authority, payments.refId, orders.orderNumber],
        join: { table: orders, on: eq(payments.orderId, orders.id) },
      };
    }
    case "customers": {
      const fields = {
        id: customers.id,
        mobile: customers.mobile,
        displayName: customers.displayName,
        createdAt: customers.createdAt,
      };
      return { table: customers, fields, columns: fields, search: [customers.mobile, customers.displayName] };
    }
    case "reviews":
      return {
        table: reviews,
        fields: { ...getTableColumns(reviews), varietyNameFa: varieties.nameFa },
        columns: getTableColumns(reviews),
        search: [reviews.comment, varieties.nameFa],
        join: { table: varieties, on: eq(reviews.varietyId, varieties.id) },
      };
    case "returns":
      return {
        table: returnRequests,
        fields: { ...getTableColumns(returnRequests), orderNumber: orders.orderNumber },
        columns: getTableColumns(returnRequests),
        search: [returnRequests.reason, orders.orderNumber],
        join: { table: orders, on: eq(returnRequests.orderId, orders.id) },
      };
    case "bank_accounts":
      return { table: bankAccounts, fields: getTableColumns(bankAccounts), columns: getTableColumns(bankAccounts), search: [bankAccounts.bankName, bankAccounts.accountHolder, bankAccounts.cardNumber] };
    case "users": {
      const fields = {
        id: adminUsers.id,
        email: adminUsers.email,
        name: adminUsers.name,
        role: adminUsers.role,
        isActive: adminUsers.isActive,
        createdAt: adminUsers.createdAt,
        updatedAt: adminUsers.updatedAt,
      };
      return {
        table: adminUsers,
        fields,
        columns: { ...fields, deletedAt: adminUsers.deletedAt },
        search: [adminUsers.name, adminUsers.email],
      };
    }
    case "auditLogs":
      return {
        table: adminAuditLogs,
        fields: getTableColumns(adminAuditLogs),
        columns: getTableColumns(adminAuditLogs),
        search: [adminAuditLogs.actorName, adminAuditLogs.action, adminAuditLogs.resource, adminAuditLogs.recordId],
      };
    case "home_gallery":
      return {
        table: homeGallery,
        fields: getTableColumns(homeGallery),
        columns: getTableColumns(homeGallery),
        search: [homeGallery.titleFa, homeGallery.descriptionFa],
      };
    case "packaging_options":
      return {
        table: packagingOptions,
        fields: getTableColumns(packagingOptions),
        columns: getTableColumns(packagingOptions),
        search: [packagingOptions.nameFa, packagingOptions.bagMaterialFa],
      };
    case "product_badges":
      return {
        table: productBadges,
        fields: getTableColumns(productBadges),
        columns: getTableColumns(productBadges),
        search: [productBadges.titleFa, productBadges.subtitleFa],
      };
    case "coupons":
      return {
        table: coupons,
        fields: getTableColumns(coupons),
        columns: getTableColumns(coupons),
        search: [coupons.code],
      };
    case "pickup_locations":
      return {
        table: pickupLocations,
        fields: getTableColumns(pickupLocations),
        columns: getTableColumns(pickupLocations),
        search: [pickupLocations.titleFa, pickupLocations.addressFa, pickupLocations.city, pickupLocations.province],
      };
    case "guides":
      return {
        table: guideArticles,
        fields: getTableColumns(guideArticles),
        columns: getTableColumns(guideArticles),
        search: [guideArticles.title, guideArticles.slug, guideArticles.category, guideArticles.summary],
      };
    case "shipping_methods":
      return {
        table: shippingMethods,
        fields: getTableColumns(shippingMethods),
        columns: getTableColumns(shippingMethods),
        search: [shippingMethods.titleFa, shippingMethods.code, shippingMethods.badgeFa],
      };
    case "shipping_zones":
      return {
        table: shippingZones,
        fields: getTableColumns(shippingZones),
        columns: getTableColumns(shippingZones),
        search: [shippingZones.labelFa, shippingZones.code, shippingZones.provincesFa],
      };
    case "settings":
      return {
        table: storeSettings,
        fields: getTableColumns(storeSettings),
        columns: getTableColumns(storeSettings),
        search: [storeSettings.onlinePaymentTitleFa, storeSettings.cardToCardTitleFa],
      };
  }
}

function whereFilter(config: ResourceQuery, filter: Record<string, unknown>, actor?: AdminIdentity): SQL | undefined {
  const predicates: SQL[] = [];
  const isDeletedVal = filter.isDeleted;
  const cleanFilter = { ...filter };
  delete cleanFilter.isDeleted;

  for (const [field, value] of Object.entries(cleanFilter)) {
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

  // Soft delete logic:
  if (config.columns.deletedAt) {
    if (actor && actor.role !== "admin") {
      predicates.push(isNull(config.columns.deletedAt));
    } else if (actor && actor.role === "admin") {
      if (isDeletedVal === true || isDeletedVal === "true") {
        predicates.push(isNotNull(config.columns.deletedAt));
      } else if (isDeletedVal === "all") {
        // Return both active and deleted
      } else {
        predicates.push(isNull(config.columns.deletedAt));
      }
    } else {
      predicates.push(isNull(config.columns.deletedAt));
    }
  }

  return and(...predicates);
}

export async function listConsoleRecords(resource: ConsoleResource, options: ConsoleListOptions, actor?: AdminIdentity) {
  if (resource === "settings") {
    await db.insert(storeSettings).values({ id: "default" }).onConflictDoNothing();
    const records = await db.select(getTableColumns(storeSettings)).from(storeSettings).limit(1);
    return { data: records, total: records.length };
  }
  const config = resourceQuery(resource);
  validateFilterEnums(resource, options.filter);
  const where = whereFilter(config, options.filter, actor);
  const sortColumn = config.columns[options.sort];
  const idColumn = config.columns.id;
  if (!sortColumn || !idColumn) throw new DomainError("VALIDATION");
  const query = db.select(config.fields).from(config.table).$dynamic();
  const countQuery = db.select({ total: count() }).from(config.table).$dynamic();
  if (config.join) {
    query.leftJoin(config.join.table, config.join.on);
    countQuery.leftJoin(config.join.table, config.join.on);
  }
  if (config.joins) {
    for (const j of config.joins) {
      query.leftJoin(j.table, j.on);
      countQuery.leftJoin(j.table, j.on);
    }
  }
  const [data, totals] = await Promise.all([
    query.where(where).orderBy(options.order === "ASC" ? asc(sortColumn) : desc(sortColumn), asc(idColumn)).limit(options.perPage).offset((options.page - 1) * options.perPage),
    countQuery.where(where),
  ]);
  if (resource === "coupons") {
    const performance = await getCouponPerformance(data.map((row) => String(row.id)));
    return { data: data.map((row) => ({ ...row, ...performance[String(row.id)] })), total: totals[0]?.total ?? 0 };
  }
  return { data, total: totals[0]?.total ?? 0 };
}

export async function getConsoleRecord(resource: ConsoleResource, id: string, actor?: AdminIdentity): Promise<Record<string, unknown>> {
  if (resource === "settings") {
    await db.insert(storeSettings).values({ id: "default" }).onConflictDoNothing();
    const [record] = await db.select(getTableColumns(storeSettings)).from(storeSettings).where(eq(storeSettings.id, "default")).limit(1);
    if (!record) throw new DomainError("NOT_FOUND");
    return record;
  }
  const config = resourceQuery(resource);
  const idColumn = config.columns.id;
  if (!idColumn) throw new DomainError("NOT_FOUND");
  const query = db.select(config.fields).from(config.table).$dynamic();
  if (config.join) query.leftJoin(config.join.table, config.join.on);
  if (config.joins) {
    for (const j of config.joins) {
      query.leftJoin(j.table, j.on);
    }
  }
  const [record] = await query.where(eq(idColumn, id)).limit(1);
  if (!record) throw new DomainError("NOT_FOUND");
  if (actor && actor.role !== "admin" && record.deletedAt) {
    throw new DomainError("NOT_FOUND");
  }
  if (resource === "coupons") {
    const performance = await getCouponPerformance([id]);
    return { ...record, ...performance[id] };
  }
  if (resource === "orders") {
    const [lines, orderPayments, orderReturns] = await Promise.all([
      db.select({
        ...getTableColumns(orderLines), varietyNameFa: varieties.nameFa, lotCode: lots.code,
      }).from(orderLines).leftJoin(varieties, eq(orderLines.varietyId, varieties.id)).leftJoin(lots, eq(orderLines.lotId, lots.id)).where(eq(orderLines.orderId, id)).orderBy(orderLines.id).limit(500),
      db.select(getTableColumns(payments)).from(payments).where(and(eq(payments.orderId, id), isNull(payments.deletedAt))).orderBy(desc(payments.requestedAt)),
      db.select(getTableColumns(returnRequests)).from(returnRequests).where(and(eq(returnRequests.orderId, id), isNull(returnRequests.deletedAt))).orderBy(desc(returnRequests.requestedAt)),
    ]);
    return { ...record, lines, payments: orderPayments, returns: orderReturns };
  }
  if (resource === "lots") {
    const privateFields = actor?.role === "admin"
      ? (await db.select({ costPerKgRial: lots.costPerKgRial, notes: lots.notes }).from(lots).where(eq(lots.id, id)).limit(1))[0]
      : undefined;
    const [mediaItems, lotSkus] = await Promise.all([
      db.select(getTableColumns(lotMedia))
        .from(lotMedia)
        .where(and(eq(lotMedia.lotId, id), isNull(lotMedia.deletedAt)))
        .orderBy(asc(lotMedia.sortOrder), asc(lotMedia.createdAt)),
      db.select(getTableColumns(skus))
        .from(skus)
        .where(and(eq(skus.lotId, id), isNull(skus.deletedAt)))
        .orderBy(asc(skus.packSizeG)),
    ]);
    return { ...record, ...privateFields, mediaItems, skus: lotSkus };
  }
  if (resource === "pickup_locations") {
    const allLots = await db
      .select({
        lotId: lots.id,
        lotCode: lots.code,
        varietyNameFa: varieties.nameFa,
      })
      .from(lots)
      .innerJoin(varieties, eq(lots.varietyId, varieties.id))
      .where(isNull(lots.deletedAt))
      .orderBy(desc(lots.createdAt));

    const existingInventory = await db
      .select()
      .from(pickupLocationInventory)
      .where(eq(pickupLocationInventory.pickupLocationId, id));

    const inventoryMap = new Map(existingInventory.map((item) => [item.lotId, item.quantityOnHandG]));

    const inventory = allLots.map((lot) => ({
      lotId: lot.lotId,
      lotCode: lot.lotCode,
      varietyNameFa: lot.varietyNameFa,
      quantityOnHandG: inventoryMap.get(lot.lotId) ?? 0,
    }));

    return { ...record, inventory };
  }
  return record;
}

export async function createConsoleBankAccount(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "bank_accounts", "create");
  const value = validated(createBankAccountSchema, input);
  return db.transaction(async (tx) => {
    const [record] = await tx.insert(bankAccounts).values({
      ...value, iban: value.iban ?? null, instructions: value.instructions ?? null,
    }).returning();
    if (!record) throw new Error("Bank account creation failed");
    await recordAdminAudit(tx, actor, "bank_accounts", "create", record.id, { isActive: record.isActive, bankName: record.bankName });
    return record;
  });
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
    const customErr = uniqueViolationToValidationError("varieties", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleLot(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "lots", "create");
  const value = validated(createLotSchema, input);
  if (value.quantityReservedG) throw new ValidationErrorWithIssues([{
    code: "custom", path: ["quantityReservedG"], message: "موجودی رزروشده فقط از طریق سفارش‌ها محاسبه می‌شود.",
  }]);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(lots).values({
        varietyId: value.varietyId,
        code: value.code,
        originProvince: value.originProvince,
        originCity: value.originCity,
        millName: value.millName ?? null,
        harvestYear: value.harvestYear,
        cropCycle: value.cropCycle,
        grade: value.grade,
        pricePerKgRial: value.pricePerKgRial,
        costPerKgRial: value.costPerKgRial ?? null,
        quantityOnHandG: value.quantityOnHandG,
        quantityReservedG: value.quantityReservedG ?? 0,
        moisturePct: value.moisturePct != null && value.moisturePct !== "" ? String(value.moisturePct) : null,
        brokenGrainPct: value.brokenGrainPct != null && value.brokenGrainPct !== "" ? String(value.brokenGrainPct) : null,
        status: value.status,
        notes: value.notes ?? null,
        receivedAt: new Date(),
      }).returning();
      if (!record) throw new Error("Lot creation failed");

      await tx.insert(lotPriceHistory).values({
        lotId: record.id,
        pricePerKgRial: record.pricePerKgRial,
        effectiveFrom: new Date(),
        changedBy: actor.name || "admin",
      });

      if (record.quantityOnHandG > 0) {
        await tx.insert(stockMovements).values({
          lotId: record.id,
          deltaG: record.quantityOnHandG,
          reason: "intake",
          note: "موجودی اولیه محموله",
          idempotencyKey: `intake:${record.id}`,
          createdBy: actor.name,
        });
      }

      // Packaging definitions in the database are the only templates. A
      // deliberately empty/disabled template list must stay empty.
      if (record.status === "active") await syncMissingLotSkus(tx, record.id);

      // Save lot media items if provided
      if (value.mediaItems && value.mediaItems.length > 0) {
        for (const [i, item] of value.mediaItems.entries()) {
          await tx.insert(lotMedia).values({
            lotId: record.id,
            mediaType: item.mediaType,
            url: item.url,
            thumbnailUrl: item.thumbnailUrl ?? null,
            titleFa: item.titleFa ?? null,
            sortOrder: item.sortOrder ?? i,
          });
        }
      }

      await recordAdminAudit(tx, actor, "lots", "create", record.id, { code: record.code, quantityOnHandG: record.quantityOnHandG });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("lots", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleSku(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "skus", "create");
  const value = validated(createSkuSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [existingDeleted] = await tx.select().from(skus)
        .where(and(eq(skus.lotId, value.lotId), eq(skus.packSizeG, value.packSizeG), isNotNull(skus.deletedAt)))
        .for("update");

      let record: typeof skus.$inferSelect | undefined;
      if (existingDeleted) {
        const [restored] = await tx.update(skus).set({
          priceRial: value.priceRial,
          packagingFeeRial: value.packagingFeeRial ?? 0,
          barcode: value.barcode ?? null,
          isActive: value.isActive ?? true,
          deletedAt: null,
          updatedAt: new Date(),
        }).where(eq(skus.id, existingDeleted.id)).returning();
        record = restored;
      } else {
        const [inserted] = await tx.insert(skus).values({
          lotId: value.lotId,
          packSizeG: value.packSizeG,
          priceRial: value.priceRial,
          packagingFeeRial: value.packagingFeeRial ?? 0,
          barcode: value.barcode ?? null,
          isActive: value.isActive ?? true,
        }).returning();
        record = inserted;
      }

      if (!record) throw new Error("Sku creation failed");
      await recordAdminAudit(tx, actor, "skus", existingDeleted ? "edit" : "create", record.id, {
        lotId: record.lotId,
        packSizeG: record.packSizeG,
        priceRial: record.priceRial,
        restored: !!existingDeleted,
      });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("skus", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleOrder(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "orders", "create");
  const value = validated(createOrderSchema, input);
  if (value.status && value.status !== "pending_payment") throw new ValidationErrorWithIssues([{
    code: "custom", path: ["status"], message: "تأیید پرداخت و تحویل فقط از طریق عملیات سفارش انجام می‌شود.",
  }]);
  try {
    return await createManualOrder(value, actor);
  } catch (error) {
    const customErr = uniqueViolationToValidationError("orders", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsolePayment(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "payments", "create");
  const value = validated(createPaymentSchema, input);
  if (value.status && value.status !== "pending") throw new ValidationErrorWithIssues([{
    code: "custom", path: ["status"], message: "وضعیت پرداخت فقط پس از تأیید پرداخت تغییر می‌کند.",
  }]);
  const authority = value.authority?.trim() || `MANUAL-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  try {
    return await db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, value.orderId)).for("update");
      if (!order || order.deletedAt || !["pending_payment", "payment_failed"].includes(order.status)) {
        throw new DomainError("CONFLICT", "manual payment requires an unpaid active order");
      }
      if (value.amountRial !== order.totalRial) throw new ValidationErrorWithIssues([{
        code: "custom", path: ["amountRial"], message: "مبلغ پرداخت باید با مبلغ نهایی سفارش برابر باشد.",
      }]);
      const holds = await tx.select().from(stockReservations).where(and(eq(stockReservations.orderId, order.id), eq(stockReservations.status, "active")))
        .orderBy(stockReservations.id).for("update");
      if (holds.length === 0 || holds.some((hold) => hold.expiresAt <= new Date())
        || holds.reduce((sum, hold) => sum + hold.quantityG, 0) !== order.totalWeightG) {
        throw new DomainError("RESERVATION_EXPIRED");
      }
      const [record] = await tx.insert(payments).values({
        orderId: value.orderId,
        provider: value.provider,
        authority,
        status: "pending",
        amountRial: value.amountRial,
        refId: value.refId ?? null,
        failureReason: value.failureReason ?? null,
        receiptTrackingCode: value.refId ?? null,
        // A back-office receipt may refer to an earlier destination. Do not
        // label the currently configured account as the one actually used.
        bankAccountSnapshot: null,
        verifiedAt: null,
      }).returning();
      if (!record) throw new Error("Payment creation failed");
      await recordAdminAudit(tx, actor, "payments", "create", record.id, { authority: record.authority, amountRial: record.amountRial, status: record.status });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("payments", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleCustomer(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "customers", "create");
  const value = validated(createCustomerSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(customers).values({
        mobile: value.mobile,
        displayName: value.displayName ?? null,
      }).returning();
      if (!record) throw new Error("Customer creation failed");
      await recordAdminAudit(tx, actor, "customers", "create", record.id, { mobile: record.mobile });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("customers", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleReview(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "reviews", "create");
  const value = validated(createReviewSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(reviews).values({
        varietyId: value.varietyId,
        customerId: value.customerId,
        orderId: value.orderId,
        rating: value.rating,
        comment: value.comment ?? null,
        isPublished: value.isPublished ?? true,
      }).returning();
      if (!record) throw new Error("Review creation failed");
      await recordAdminAudit(tx, actor, "reviews", "create", record.id, { rating: record.rating, isPublished: record.isPublished });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("reviews", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleReturn(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "returns", "create");
  const value = validated(createReturnSchema, input);
  if (value.status && value.status !== "requested") throw new ValidationErrorWithIssues([{
    code: "custom", path: ["status"], message: "درخواست مرجوعی باید از مسیر تأیید یا رد بررسی شود.",
  }]);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(returnRequests).values({
        orderId: value.orderId,
        customerId: value.customerId,
        reason: value.reason,
        status: "requested",
        refundRial: value.refundRial ?? null,
        resolutionNote: value.resolutionNote ?? null,
        resolvedAt: null,
      }).returning();
      if (!record) throw new Error("Return creation failed");
      await recordAdminAudit(tx, actor, "returns", "create", record.id, { orderId: record.orderId, reason: record.reason });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("returns", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleHomeGallery(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "home_gallery", "create");
  const value = validated(createHomeGallerySchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(homeGallery).values({
        titleFa: value.titleFa,
        mediaType: value.mediaType ?? "image",
        mediaUrl: value.mediaUrl,
        thumbnailUrl: value.thumbnailUrl ?? null,
        descriptionFa: value.descriptionFa ?? null,
        sortOrder: value.sortOrder ?? 0,
        isPublished: value.isPublished ?? true,
      }).returning();
      if (!record) throw new Error("Home gallery item creation failed");
      await recordAdminAudit(tx, actor, "home_gallery", "create", record.id, { titleFa: record.titleFa });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("home_gallery", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

async function syncActiveLotsPackaging(tx: Transaction): Promise<number> {
  const activeLots = await tx.select({ id: lots.id }).from(lots)
    .where(and(eq(lots.status, "active"), isNull(lots.deletedAt))).orderBy(asc(lots.id));
  let created = 0;
  for (const lot of activeLots) created += (await syncMissingLotSkus(tx, lot.id)).created;
  return created;
}

export async function createConsolePackagingOption(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "packaging_options", "create");
  const value = validated(createPackagingOptionSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [existingDeleted] = await tx.select().from(packagingOptions)
        .where(and(eq(packagingOptions.weightG, value.weightG), isNotNull(packagingOptions.deletedAt)))
        .for("update");

      let record: typeof packagingOptions.$inferSelect | undefined;
      if (existingDeleted) {
        const [restored] = await tx.update(packagingOptions).set({
          nameFa: value.nameFa,
          bagMaterialFa: value.bagMaterialFa ?? "کیسه متقال سنتی",
          defaultPackagingFeeRial: value.defaultPackagingFeeRial ?? 0,
          sortOrder: value.sortOrder ?? 0,
          isActive: value.isActive ?? true,
          deletedAt: null,
        }).where(eq(packagingOptions.id, existingDeleted.id)).returning();
        record = restored;
      } else {
        const [inserted] = await tx.insert(packagingOptions).values({
          nameFa: value.nameFa,
          weightG: value.weightG,
          bagMaterialFa: value.bagMaterialFa ?? "کیسه متقال سنتی",
          defaultPackagingFeeRial: value.defaultPackagingFeeRial ?? 0,
          sortOrder: value.sortOrder ?? 0,
          isActive: value.isActive ?? true,
        }).returning();
        record = inserted;
      }

      if (!record) throw new Error("Packaging option creation failed");
      const createdSkus = record.isActive ? await syncActiveLotsPackaging(tx) : 0;
      await recordAdminAudit(tx, actor, "packaging_options", existingDeleted ? "edit" : "create", record.id, {
        nameFa: record.nameFa,
        weightG: record.weightG,
        restored: !!existingDeleted,
        createdSkus,
      });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("packaging_options", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleProductBadge(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "product_badges", "create");
  const value = validated(createProductBadgeSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(productBadges).values({
        titleFa: value.titleFa,
        subtitleFa: value.subtitleFa,
        iconEmoji: value.iconEmoji ?? "🌾",
        sortOrder: value.sortOrder ?? 0,
        isActive: value.isActive ?? true,
      }).returning();
      if (!record) throw new Error("Product badge creation failed");
      await recordAdminAudit(tx, actor, "product_badges", "create", record.id, { titleFa: record.titleFa });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("product_badges", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleCoupon(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "coupons", "create");
  const value = validated(createCouponSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(coupons).values({
        code: value.code.toUpperCase(),
        discountType: value.discountType,
        discountValue: value.discountValue,
        maxDiscountToman: value.maxDiscountToman ?? null,
        minOrderToman: value.minOrderToman ?? 0,
        usageLimit: value.usageLimit ?? null,
        expiresAt: value.expiresAt ? new Date(value.expiresAt) : null,
        isActive: value.isActive ?? true,
      }).returning();
      if (!record) throw new Error("Coupon creation failed");
      await recordAdminAudit(tx, actor, "coupons", "create", record.id, { code: record.code });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("coupons", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsolePickupLocation(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "pickup_locations", "create");
  const value = validated(createPickupLocationSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(pickupLocations).values({
        titleFa: value.titleFa,
        addressFa: value.addressFa,
        city: value.city,
        province: value.province,
        phone: value.phone,
        operatingHoursFa: value.operatingHoursFa,
        estimatedReadyTimeFa: value.estimatedReadyTimeFa ?? "تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش",
        mapUrl: value.mapUrl || null,
        sortOrder: value.sortOrder ?? 0,
        isActive: value.isActive ?? true,
      }).returning();
      if (!record) throw new Error("Pickup location creation failed");

      if (Array.isArray(value.inventory)) {
        for (const item of value.inventory) {
          if (item && item.lotId) {
            const qty = Math.max(0, Math.floor(Number(item.quantityOnHandG) || 0));
            await tx.insert(pickupLocationInventory).values({
              pickupLocationId: record.id,
              lotId: item.lotId,
              quantityOnHandG: qty,
            });
          }
        }
      }

      await recordAdminAudit(tx, actor, "pickup_locations", "create", record.id, { titleFa: record.titleFa, city: record.city });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("pickup_locations", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleGuide(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "guides", "create");
  const value = validated(createGuideSchema, input);
  try {
    return await db.transaction(async (tx) => {
      let sections = value.sections ?? [];
      if (sections.length === 0 && value.content) {
        const paragraphs = value.content.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
        sections = [{ heading: "محتوای راهنما", paragraphs }];
      }

      const [record] = await tx.insert(guideArticles).values({
        slug: value.slug,
        title: value.title,
        summary: value.summary,
        category: value.category,
        content: value.content ?? null,
        heroImageUrl: value.heroImageUrl ?? null,
        galleryImageUrls: value.galleryImageUrls ?? [],
        sections,
        relatedSlugs: value.relatedSlugs ?? [],
        sortOrder: value.sortOrder ?? 0,
        isPublished: value.isPublished ?? true,
      }).returning();
      if (!record) throw new Error("Guide creation failed");
      await recordAdminAudit(tx, actor, "guides", "create", record.id, { slug: record.slug, title: record.title });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("guides", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleShippingMethod(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "shipping_methods", "create");
  const value = validated(createShippingMethodSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(shippingMethods).values(value).returning();
      if (!record) throw new Error("Shipping method creation failed");
      await recordAdminAudit(tx, actor, "shipping_methods", "create", record.id, { code: record.code, titleFa: record.titleFa });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("shipping_methods", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function createConsoleShippingZone(input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, "shipping_zones", "create");
  const value = validated(createShippingZoneSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const [record] = await tx.insert(shippingZones).values(value).returning();
      if (!record) throw new Error("Shipping zone creation failed");
      await recordAdminAudit(tx, actor, "shipping_zones", "create", record.id, { code: record.code, labelFa: record.labelFa });
      return record;
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError("shipping_zones", error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function updateConsoleRecord(resource: ConsoleResource, id: string, input: unknown, actor: AdminIdentity) {
  assertAdminPermission(actor, resource, "edit");
  try {
    return await db.transaction(async (tx) => {
      if (resource === "bank_accounts") {
        const value = validated(updateBankAccountSchema, input);
        const [before] = await tx.select().from(bankAccounts).where(eq(bankAccounts.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const merged = validated(createBankAccountSchema, {
          bankName: value.bankName ?? before.bankName,
          accountHolder: value.accountHolder ?? before.accountHolder,
          cardNumber: value.cardNumber ?? before.cardNumber,
          iban: value.iban === undefined ? before.iban : value.iban,
          instructions: value.instructions === undefined ? before.instructions : value.instructions,
          isActive: value.isActive ?? before.isActive,
          sortOrder: value.sortOrder ?? before.sortOrder,
        });
        const [after] = await tx.update(bankAccounts).set({ ...merged, updatedAt: new Date(), ...(value.restore ? { deletedAt: null } : {}) })
          .where(eq(bankAccounts.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, "bank_accounts", "edit", id, { changedFields: Object.keys(value), isActive: after.isActive });
        return after;
      }
      if (resource === "varieties") {
        const value = validated(updateVarietySchema, input);
        const [before] = await tx.select().from(varieties).where(eq(varieties.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const { restore, ...fields } = value;
        const payload: Record<string, unknown> = { ...fields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(varieties).set(payload).where(eq(varieties.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { fields: Object.keys(value), wasPublished: before.isPublished, isPublished: after.isPublished });
        return after;
      }
      if (resource === "lots") {
        const value = validated(updateLotSchema, input);
        const [before] = await tx.select().from(lots).where(eq(lots.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        if (value.quantityOnHandG !== undefined && value.quantityOnHandG < before.quantityReservedG) {
          throw new ValidationErrorWithIssues([{ code: "custom", path: ["quantityOnHandG"], message: "موجودی نمی‌تواند از مقدار رزروشده کمتر باشد." }]);
        }
        const { restore, mediaItems, ...lotFields } = value;
        const payload: Record<string, unknown> = { ...lotFields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        if (value.moisturePct !== undefined) {
          payload.moisturePct = value.moisturePct == null || value.moisturePct === "" ? null : String(value.moisturePct);
        }
        if (value.brokenGrainPct !== undefined) {
          payload.brokenGrainPct = value.brokenGrainPct == null || value.brokenGrainPct === "" ? null : String(value.brokenGrainPct);
        }

        const [after] = await tx.update(lots).set(payload).where(eq(lots.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");

        if (mediaItems !== undefined) {
          await tx.delete(lotMedia).where(eq(lotMedia.lotId, id));
          for (const [i, item] of mediaItems.entries()) {
            await tx.insert(lotMedia).values({
              lotId: id,
              mediaType: item.mediaType,
              url: item.url,
              thumbnailUrl: item.thumbnailUrl ?? null,
              titleFa: item.titleFa ?? null,
              sortOrder: item.sortOrder ?? i,
            });
          }
        }

        if (value.quantityOnHandG !== undefined && value.quantityOnHandG !== before.quantityOnHandG) {
          const delta = value.quantityOnHandG - before.quantityOnHandG;
          await tx.insert(stockMovements).values({
            lotId: id,
            deltaG: delta,
            reason: delta > 0 ? "intake" : "recount",
            note: delta > 0 ? "افزایش موجودی توسط مدیر" : "کاهش موجودی توسط مدیر",
            idempotencyKey: `adjust:${id}:${Date.now()}`,
            createdBy: actor.name,
          });
        }
        if (after.status === "active" && !after.deletedAt) await syncMissingLotSkus(tx, id);
        if (value.pricePerKgRial !== undefined && value.pricePerKgRial !== before.pricePerKgRial) {
          await tx.insert(lotPriceHistory).values({
            lotId: id,
            pricePerKgRial: value.pricePerKgRial,
            effectiveFrom: new Date(),
            changedBy: actor.name || "admin",
          });
          const lotSkus = await tx.select().from(skus)
            .where(and(eq(skus.lotId, id), eq(skus.isActive, true), isNull(skus.deletedAt)));
          for (const item of lotSkus) {
            const { totalRial } = derivePrice({
              pricePerKgRial: rial(value.pricePerKgRial),
              packSizeG: grams(item.packSizeG),
              packagingFeeRial: rial(item.packagingFeeRial),
            });
            const priceRial = roundToDisplayStep(totalRial);
            await tx.update(skus).set({ priceRial, updatedAt: new Date() }).where(eq(skus.id, item.id));
          }
        }

        await recordAdminAudit(tx, actor, "lots", "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "skus") {
        const value = validated(updateSkuSchema, input);
        const { restore, ...skuFields } = value;
        const payload: Record<string, unknown> = { ...skuFields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(skus).set(payload).where(eq(skus.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, "skus", "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "orders") {
        const value = validated(updateOrderSchema, input);
        const { restore, ...orderFields } = value;
        const payload: Record<string, unknown> = { ...orderFields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(orders).set(payload).where(eq(orders.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, "orders", "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "payments") {
        const value = validated(updatePaymentSchema, input);
        const { restore, ...paymentFields } = value;
        const payload: Record<string, unknown> = { ...paymentFields };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(payments).set(payload).where(eq(payments.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, "payments", "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "customers") {
        const value = validated(updateCustomerSchema, input);
        const { restore, ...custFields } = value;
        const payload: Record<string, unknown> = { ...custFields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(customers).set(payload).where(eq(customers.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, "customers", "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "reviews") {
        const value = validated(updateReviewSchema, input);
        const [before] = await tx.select().from(reviews).where(eq(reviews.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const { restore, ...reviewFields } = value;
        const payload: Record<string, unknown> = { ...reviewFields };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(reviews).set(payload).where(eq(reviews.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "returns") {
        const value = validated(updateReturnSchema, input);
        const { restore, ...returnFields } = value;
        const payload: Record<string, unknown> = { ...returnFields };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(returnRequests).set(payload).where(eq(returnRequests.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, "returns", "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "home_gallery") {
        const value = validated(updateHomeGallerySchema, input);
        const { restore, ...galleryFields } = value;
        const payload: Record<string, unknown> = { ...galleryFields };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(homeGallery).set(payload).where(eq(homeGallery.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "packaging_options") {
        const value = validated(updatePackagingOptionSchema, input);
        const { restore, ...packFields } = value;
        const payload: Record<string, unknown> = { ...packFields };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(packagingOptions).set(payload).where(eq(packagingOptions.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        const createdSkus = after.isActive && !after.deletedAt ? await syncActiveLotsPackaging(tx) : 0;
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value), createdSkus });
        return after;
      }
      if (resource === "product_badges") {
        const value = validated(updateProductBadgeSchema, input);
        const { restore, ...badgeFields } = value;
        const payload: Record<string, unknown> = { ...badgeFields };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(productBadges).set(payload).where(eq(productBadges.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "coupons") {
        const value = validated(updateCouponSchema, input);
        const [before] = await tx.select().from(coupons).where(eq(coupons.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        validated(createCouponSchema, {
          code: value.code ?? before.code,
          discountType: value.discountType ?? before.discountType,
          discountValue: value.discountValue ?? before.discountValue,
          maxDiscountToman: value.maxDiscountToman === undefined ? before.maxDiscountToman : value.maxDiscountToman,
          minOrderToman: value.minOrderToman ?? before.minOrderToman,
          usageLimit: value.usageLimit === undefined ? before.usageLimit : value.usageLimit,
          expiresAt: value.expiresAt === undefined ? before.expiresAt : value.expiresAt,
          isActive: value.isActive ?? before.isActive,
        });
        const { restore, ...couponFields } = value;
        const payload: Record<string, unknown> = { ...couponFields };
        if (couponFields.code) payload.code = couponFields.code.toUpperCase();
        if (couponFields.expiresAt) payload.expiresAt = new Date(couponFields.expiresAt);
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(coupons).set(payload).where(eq(coupons.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "pickup_locations") {
        const value = validated(updatePickupLocationSchema, input);
        const { restore, inventory, ...locFields } = value;
        const payload: Record<string, unknown> = { ...locFields };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(pickupLocations).set(payload).where(eq(pickupLocations.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");

        if (Array.isArray(inventory)) {
          for (const item of inventory) {
            if (item && item.lotId) {
              const qty = Math.max(0, Math.floor(Number(item.quantityOnHandG) || 0));
              await tx
                .insert(pickupLocationInventory)
                .values({
                  pickupLocationId: id,
                  lotId: item.lotId,
                  quantityOnHandG: qty,
                  updatedAt: new Date(),
                })
                .onConflictDoUpdate({
                  target: [pickupLocationInventory.pickupLocationId, pickupLocationInventory.lotId],
                  set: {
                    quantityOnHandG: qty,
                    updatedAt: new Date(),
                  },
                });
            }
          }
        }

        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "guides") {
        const value = validated(updateGuideSchema, input);
        const [before] = await tx.select().from(guideArticles).where(eq(guideArticles.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const { restore, ...guideFields } = value;
        const payload: Record<string, unknown> = { ...guideFields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        if (value.content !== undefined && (value.sections === undefined || value.sections.length === 0)) {
          if (value.content) {
            const paragraphs = value.content.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
            payload.sections = [{ heading: "محتوای راهنما", paragraphs }];
          }
        }
        const [after] = await tx.update(guideArticles).set(payload).where(eq(guideArticles.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "shipping_methods") {
        const value = validated(updateShippingMethodSchema, input);
        const [before] = await tx.select().from(shippingMethods).where(eq(shippingMethods.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const { restore, ...fields } = value;
        const payload: Record<string, unknown> = { ...fields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(shippingMethods).set(payload).where(eq(shippingMethods.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "shipping_zones") {
        const value = validated(updateShippingZoneSchema, input);
        const [before] = await tx.select().from(shippingZones).where(eq(shippingZones.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const { restore, ...fields } = value;
        const payload: Record<string, unknown> = { ...fields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(shippingZones).set(payload).where(eq(shippingZones.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value) });
        return after;
      }
      if (resource === "wholesale_inquiries") {
        const value = validated(updateWholesaleInquirySchema, input);
        const [before] = await tx.select().from(wholesaleInquiries).where(eq(wholesaleInquiries.id, id)).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const { restore, ...fields } = value;
        const payload: Record<string, unknown> = { ...fields, updatedAt: new Date() };
        if (restore && actor.role === "admin") payload.deletedAt = null;
        const [after] = await tx.update(wholesaleInquiries).set(payload).where(eq(wholesaleInquiries.id, id)).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        await recordAdminAudit(tx, actor, resource, "edit", id, { changedFields: Object.keys(value), status: after.status });
        return after;
      }
      if (resource === "settings") {
        const value = validated(updateStoreSettingsSchema, input);
        await tx.insert(storeSettings).values({ id: "default" }).onConflictDoNothing();
        const [before] = await tx.select().from(storeSettings).where(eq(storeSettings.id, "default")).for("update");
        if (!before) throw new DomainError("NOT_FOUND");
        const payload: Record<string, unknown> = { ...value, updatedAt: new Date() };
        const [after] = await tx.update(storeSettings).set(payload).where(eq(storeSettings.id, "default")).returning();
        if (!after) throw new DomainError("NOT_FOUND");
        invalidateSettingsCache();
        await recordAdminAudit(tx, actor, resource, "edit", "default", { changedFields: Object.keys(value) });
        return after;
      }
      throw new DomainError("FORBIDDEN");
    });
  } catch (error) {
    const customErr = uniqueViolationToValidationError(resource, error);
    if (customErr) throw customErr;
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT");
    throw error;
  }
}

export async function deleteConsoleRecord(resource: ConsoleResource, id: string, actor: AdminIdentity) {
  assertAdminPermission(actor, resource, "delete");
  const config = resourceQuery(resource);
  const table = config.table;
  const idColumn = config.columns.id;
  if (!idColumn || !config.columns.deletedAt) throw new DomainError("FORBIDDEN");

  return await db.transaction(async (tx) => {
    if (resource === "users") {
      await tx.execute(sql`select pg_advisory_xact_lock(729431012)`);
    }
    const [before] = await tx.select().from(table).where(eq(idColumn, id)).for("update");
    if (!before) throw new DomainError("NOT_FOUND");
    const updateSet: Record<string, unknown> = { deletedAt: new Date() };
    if (resource === "users") {
      const userRow = before as typeof adminUsers.$inferSelect;
      if (userRow.role === "admin" && userRow.isActive && !userRow.deletedAt) {
        const [activeCount] = await tx
          .select({ total: sql<number>`count(*)::int` })
          .from(adminUsers)
          .where(and(eq(adminUsers.role, "admin"), eq(adminUsers.isActive, true), isNull(adminUsers.deletedAt)));
        if ((activeCount?.total ?? 0) <= 1) {
          throw new DomainError("CONFLICT", "the last active administrator cannot be deleted", {}, "امکان حذف آخرین مدیر فعال سامانه وجود ندارد.");
        }
      }
      updateSet.isActive = false;
      updateSet.sessionVersion = sql`${adminUsers.sessionVersion} + 1`;
    }
    const [after] = await tx.update(table).set(updateSet).where(eq(idColumn, id)).returning();
    if (!after) throw new DomainError("NOT_FOUND");
    await recordAdminAudit(tx, actor, resource, "delete", id, { deletedAt: new Date().toISOString() });
    return after;
  });
}

export async function syncConsoleLotPackaging(id: string, actor: AdminIdentity) {
  assertAdminPermission(actor, "lots", "edit");
  return db.transaction(async (tx) => {
    const result = await syncMissingLotSkus(tx, id);
    await recordAdminAudit(tx, actor, "lots", "edit", id, { action: "sync_packaging", ...result });
    return { id, ...result };
  });
}

export async function cancelConsoleOrder(id: string, actor: AdminIdentity) {
  assertAdminPermission(actor, "orders", "edit");
  const [order] = await db.select().from(orders).where(and(eq(orders.id, id), isNull(orders.deletedAt)));
  if (!order) throw new DomainError("NOT_FOUND");
  await cancelOrder(id, order.customerId, async (tx) => {
    await recordAdminAudit(tx, actor, "orders", "edit", id, { action: "cancel" });
  });
  return getConsoleRecord("orders", id, actor);
}

export async function deliverConsoleOrder(id: string, actor: AdminIdentity) {
  await markOrderDelivered(id, actor);
  return getConsoleRecord("orders", id, actor);
}

export async function fulfillConsoleOrder(
  id: string,
  actor: AdminIdentity,
  shippingDetails?: FulfillOrderShippingDetails,
) {
  await markOrderFulfilled(id, actor, shippingDetails);
  return getConsoleRecord("orders", id);
}

export async function resendConsoleOrderSms(
  id: string,
  actor: AdminIdentity,
  stage?: "placed" | "paid" | "shipped" | "cancelled" | "suspended",
  reason?: string,
) {
  assertAdminPermission(actor, "orders", "show");
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!order) throw new DomainError("NOT_FOUND");

  const targetStage =
    stage || (order.status === "fulfilled" ? "shipped" : order.status === "paid" ? "paid" : "placed");

  if (targetStage === "suspended") {
    await notifyOrderSuspended({
      mobile: order.shipRecipientMobile,
      recipientName: order.shipRecipientName,
      orderNumber: order.orderNumber,
      reason: reason || "نقص در اطلاعات یا نیاز به هماهنگی",
    });
  } else if (targetStage === "shipped") {
    const methodCode = order.shippingMethod;
    const [method] = methodCode ? await db.select({ titleFa: shippingMethods.titleFa }).from(shippingMethods)
      .where(eq(shippingMethods.code, methodCode)).limit(1) : [];
    const methodTitle = method?.titleFa ?? methodCode ?? "ارسال";
    await notifyOrderShipped({
      mobile: order.shipRecipientMobile,
      recipientName: order.shipRecipientName,
      orderNumber: order.orderNumber,
      shippingMethodTitle: methodTitle,
      trackingCode: order.shippingTrackingCode || undefined,
    });
  } else if (targetStage === "paid") {
    await notifyOrderPaid({
      mobile: order.shipRecipientMobile,
      recipientName: order.shipRecipientName,
      orderNumber: order.orderNumber,
      amountToman: Math.round(order.totalRial / 10),
    });
  } else if (targetStage === "cancelled") {
    await notifyOrderCancelled({
      mobile: order.shipRecipientMobile,
      recipientName: order.shipRecipientName,
      orderNumber: order.orderNumber,
    });
  } else {
    await notifyOrderPlaced({
      mobile: order.shipRecipientMobile,
      recipientName: order.shipRecipientName,
      orderNumber: order.orderNumber,
      totalToman: Math.round(order.totalRial / 10),
      paymentMethod: order.paymentMethod,
    });
  }

  await db.transaction(async (tx) => {
    await recordAdminAudit(tx, actor, "orders", "update", id, {
      action: "resend_sms",
      stage: targetStage,
      recipientMobile: order.shipRecipientMobile,
    });
  });

  return { success: true, orderId: id, stage: targetStage };
}

export async function verifyConsolePayment(id: string, actor: AdminIdentity, input: unknown = {}) {
  assertAdminPermission(actor, "payments", "verify");
  const verification = validated(paymentVerificationActionSchema, input);
  const [payment] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
  if (!payment) throw new DomainError("NOT_FOUND");
  if (payment.status !== "pending") throw new DomainError("CONFLICT");
  if (payment.deletedAt) throw new DomainError("CONFLICT");

  if (payment.provider !== "digipay") validated(emptyActionSchema, verification);

  if (payment.provider === "card_to_card") {
    await db.transaction(async (tx) => {
      await settlePendingPayment(tx, id, { refId: payment.receiptTrackingCode ?? undefined, requireUnexpiredHold: true });
      await recordAdminAudit(tx, actor, "payments", "verify", id, {
        provider: "card_to_card", orderId: payment.orderId, trackingCode: payment.receiptTrackingCode,
      });
    });

    const [order] = await db.select().from(orders).where(eq(orders.id, payment.orderId)).limit(1);
    if (order) {
      await notifyOrderPaid({
        mobile: order.shipRecipientMobile,
        recipientName: order.shipRecipientName,
        orderNumber: order.orderNumber,
        amountToman: Math.round(payment.amountRial / 10),
        refId: payment.receiptTrackingCode || undefined,
      });
    }

    return getConsoleRecord("payments", id);
  }

  const env = loadEnv();
  if (payment.provider === "digipay") {
    const { trackingCode, type } = validated(digipayReconciliationSchema, verification);
    await verifyPayment(payment.authority, env.SITE_URL, async (tx, result) => {
      await recordAdminAudit(tx, actor, "payments", "verify", id, { success: result.success, orderId: result.orderId });
    }, { trackingCode, type, providerId: payment.authority, amount: String(payment.amountRial), orderId: payment.orderId });
    return getConsoleRecord("payments", id);
  }
  if (payment.provider !== "zarinpal" || !env.ZARINPAL_MERCHANT_ID || env.ZARINPAL_SANDBOX) throw new DomainError("CONFLICT");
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
    const todayPaid = and(
      inArray(orders.status, ["paid", "fulfilled"]),
      isNull(orders.deletedAt),
      sql`(${orders.paidAt} at time zone 'Asia/Tehran')::date = (now() at time zone 'Asia/Tehran')::date`,
      sql`exists (select 1 from ${payments} where ${payments.orderId} = ${orders.id} and ${payments.provider} in ('zarinpal', 'digipay', 'card_to_card') and ${payments.status} = 'paid' and ${payments.deletedAt} is null)`,
    );
    metric("revenueTodayRial", db.select({ value: sql<string>`coalesce(sum(${orders.totalRial}), 0)` }).from(orders).where(todayPaid));
    metric("paidOrdersToday", db.select({ value: count() }).from(orders).where(todayPaid));
    metric("failedPayments", db.select({ value: count() }).from(payments).where(and(eq(payments.provider, "zarinpal"), eq(payments.status, "failed"), isNull(payments.deletedAt))));
    metric("pendingPayments", db.select({ value: count() }).from(payments).where(and(eq(payments.provider, "zarinpal"), eq(payments.status, "pending"), isNull(payments.deletedAt))));
  }
  if (actor.role === "admin" || actor.role === "orders") {
    metric("pendingFulfillment", db.select({ value: count() }).from(orders).where(and(eq(orders.status, "paid"), isNull(orders.deletedAt))));
    metric("openReturns", db.select({ value: count() }).from(returnRequests).where(and(eq(returnRequests.status, "requested"), isNull(returnRequests.deletedAt))));
    metric("totalCustomers", db.select({ value: count() }).from(customers).where(isNull(customers.deletedAt)));
  }
  if (actor.role === "admin" || actor.role === "content") {
    metric("activeLots", db.select({ value: count() }).from(lots).where(and(eq(lots.status, "active"), isNull(lots.deletedAt))));
    metric("lowInventoryLots", db.select({ value: count() }).from(lots).where(and(eq(lots.status, "active"), isNull(lots.deletedAt), sql`${lots.quantityOnHandG} - ${lots.quantityReservedG} < 10000`)));
    metric("unpublishedVarieties", db.select({ value: count() }).from(varieties).where(and(eq(varieties.isPublished, false), isNull(varieties.deletedAt))));
    metric("unpublishedReviews", db.select({ value: count() }).from(reviews).where(and(eq(reviews.isPublished, false), isNull(reviews.deletedAt))));
  }
  await Promise.all(tasks);
  return metrics;
}
