import { z } from "zod";
import { DomainError } from "../../globals/errors";

export const CONSOLE_RESOURCES = [
  "varieties", "lots", "skus", "orders", "payments", "customers", "reviews", "returns", "users", "auditLogs",
] as const;
export type ConsoleResource = (typeof CONSOLE_RESOURCES)[number];

export function consoleResource(value: string): ConsoleResource {
  if (!(CONSOLE_RESOURCES as readonly string[]).includes(value)) throw new DomainError("NOT_FOUND");
  return value as ConsoleResource;
}

export const uuidSchema = z.string().uuid();
export function consoleId(value: string): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) throw new DomainError("VALIDATION");
  return parsed.data;
}

export interface ConsoleListOptions {
  page: number;
  perPage: number;
  sort: string;
  order: "ASC" | "DESC";
  filter: Record<string, unknown>;
}

/** Only these fields may be used in SQL ordering/filtering. */
export const listFields: Record<ConsoleResource, { sorts: readonly string[]; filters: readonly string[]; defaultSort: string }> = {
  varieties: { sorts: ["id", "slug", "nameFa", "sortOrder", "isPublished", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "isPublished", "grainType", "isDeleted"], defaultSort: "sortOrder" },
  lots: { sorts: ["id", "code", "harvestYear", "pricePerKgRial", "quantityOnHandG", "quantityReservedG", "status", "createdAt"], filters: ["id", "ids", "q", "status", "varietyId", "isDeleted"], defaultSort: "createdAt" },
  skus: { sorts: ["id", "packSizeG", "priceRial", "isActive", "createdAt"], filters: ["id", "ids", "q", "isActive", "lotId", "isDeleted"], defaultSort: "createdAt" },
  orders: { sorts: ["id", "orderNumber", "status", "totalRial", "createdAt", "paidAt", "fulfilledAt"], filters: ["id", "ids", "q", "status", "customerId", "isDeleted"], defaultSort: "createdAt" },
  payments: { sorts: ["id", "status", "provider", "amountRial", "requestedAt", "verifiedAt"], filters: ["id", "ids", "q", "status", "provider", "orderId", "isDeleted"], defaultSort: "requestedAt" },
  customers: { sorts: ["id", "mobile", "displayName", "createdAt"], filters: ["id", "ids", "q", "isDeleted"], defaultSort: "createdAt" },
  reviews: { sorts: ["id", "rating", "isPublished", "createdAt"], filters: ["id", "ids", "q", "isPublished", "varietyId", "isDeleted"], defaultSort: "createdAt" },
  returns: { sorts: ["id", "status", "requestedAt", "resolvedAt"], filters: ["id", "ids", "q", "status", "orderId", "customerId", "isDeleted"], defaultSort: "requestedAt" },
  users: { sorts: ["id", "name", "email", "role", "isActive", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "role", "isActive", "isDeleted"], defaultSort: "createdAt" },
  auditLogs: { sorts: ["id", "actorName", "action", "resource", "createdAt"], filters: ["id", "ids", "q", "resource", "actorId", "action", "recordId"], defaultSort: "createdAt" },
};

export function listOptions(url: URL, resource: ConsoleResource): ConsoleListOptions {
  const page = Number(url.searchParams.get("page") ?? "1");
  const perPage = Number(url.searchParams.get("perPage") ?? "25");
  const config = listFields[resource];
  const sort = url.searchParams.get("sort") ?? config.defaultSort;
  const order = url.searchParams.get("order") ?? "DESC";
  if (!Number.isSafeInteger(page) || page < 1 || page > 10_000 || !Number.isSafeInteger(perPage) || perPage < 1 || perPage > 100 || !config.sorts.includes(sort) || (order !== "ASC" && order !== "DESC")) {
    throw new DomainError("VALIDATION");
  }
  const rawFilter = url.searchParams.get("filter") ?? "{}";
  if (rawFilter.length > 8192) throw new DomainError("VALIDATION");
  let filter: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawFilter);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
    filter = parsed as Record<string, unknown>;
  } catch { throw new DomainError("VALIDATION"); }
  for (const [key, value] of Object.entries(filter)) {
    if (!config.filters.includes(key)) throw new DomainError("VALIDATION");
    if (value === undefined || value === null || value === "") { delete filter[key]; continue; }
    if (key === "ids") {
      if (!Array.isArray(value) || value.length > 100) throw new DomainError("VALIDATION");
      filter[key] = value.map((id) => consoleId(String(id)));
    } else if (key === "id" || key.endsWith("Id")) {
      filter[key] = consoleId(String(value));
    } else if (["isPublished", "isActive"].includes(key)) {
      if (typeof value !== "boolean") throw new DomainError("VALIDATION");
    } else if (key === "isDeleted") {
      if (typeof value !== "boolean" && typeof value !== "string") throw new DomainError("VALIDATION");
      if (typeof value === "string" && !["true", "false", "all"].includes(value)) throw new DomainError("VALIDATION");
    } else if (typeof value !== "string" || value.length > (key === "q" ? 200 : 64)) {
      throw new DomainError("VALIDATION");
    }
  }
  return { page, perPage, sort, order, filter };
}

const enumFilters: Partial<Record<ConsoleResource, Record<string, readonly string[]>>> = {
  varieties: { grainType: ["long", "medium", "short"] },
  lots: { status: ["incoming", "active", "depleted", "quarantined", "archived"] },
  orders: { status: ["pending_payment", "paid", "payment_failed", "fulfilled", "cancelled", "returned"] },
  payments: { status: ["pending", "paid", "failed"], provider: ["zarinpal", "fake"] },
  returns: { status: ["requested", "approved", "rejected", "completed"] },
  users: { role: ["admin", "content", "orders", "finance"] },
};

export function validateFilterEnums(resource: ConsoleResource, filter: Record<string, unknown>): void {
  for (const [key, allowed] of Object.entries(enumFilters[resource] ?? {})) {
    if (filter[key] !== undefined && !allowed.includes(String(filter[key]))) throw new DomainError("VALIDATION");
  }
}

const safeImageUrl = z.string().max(2048).refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//") && !/[\\\u0000-\u0020]/.test(value)) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}, "نشانی تصویر باید HTTPS یا مسیر داخلی سایت باشد.").nullable();

const varietyShape = {
  slug: z.string().min(1).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  nameFa: z.string().trim().min(1).max(128),
  nameEn: z.string().trim().max(128).nullable(),
  grainType: z.enum(["long", "medium", "short"]),
  isImported: z.boolean(),
  summaryFa: z.string().max(2000).nullable(),
  descriptionFa: z.string().max(30_000).nullable(),
  attributes: z.record(z.string().max(80), z.string().max(2000)).refine((v) => Object.keys(v).length <= 40),
  heroImageUrl: safeImageUrl,
  sortOrder: z.coerce.number().int().min(-10000).max(10000),
  isPublished: z.boolean(),
};
export const createVarietySchema = z.object({
  ...varietyShape,
  nameEn: varietyShape.nameEn.optional(),
  isImported: varietyShape.isImported.optional(),
  summaryFa: varietyShape.summaryFa.optional(),
  descriptionFa: varietyShape.descriptionFa.optional(),
  attributes: varietyShape.attributes.optional(),
  heroImageUrl: varietyShape.heroImageUrl.optional(),
  sortOrder: varietyShape.sortOrder.optional(),
  isPublished: varietyShape.isPublished.optional(),
}).strict();
export const updateVarietySchema = z.object(varietyShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const lotShape = {
  varietyId: z.string().uuid(),
  code: z.string().trim().min(1).max(32),
  originProvince: z.string().trim().min(1).max(64),
  originCity: z.string().trim().min(1).max(64),
  millName: z.string().trim().max(128).nullable().optional(),
  harvestYear: z.coerce.number().int().min(1380).max(1500),
  cropCycle: z.enum(["first", "ratoon"]),
  grade: z.enum(["momtaz", "darajeh_yek", "darajeh_do", "daneh_shekasteh"]),
  pricePerKgRial: z.coerce.number().int().min(1),
  costPerKgRial: z.coerce.number().int().min(0).nullable().optional(),
  quantityOnHandG: z.coerce.number().int().min(0),
  quantityReservedG: z.coerce.number().int().min(0).optional(),
  moisturePct: z.union([z.string(), z.number()]).nullable().optional(),
  brokenGrainPct: z.union([z.string(), z.number()]).nullable().optional(),
  status: z.enum(["incoming", "active", "depleted", "quarantined", "archived"]),
  notes: z.string().max(2000).nullable().optional(),
};
export const createLotSchema = z.object(lotShape).strict();
export const updateLotSchema = z.object(lotShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const skuShape = {
  lotId: z.string().uuid(),
  packSizeG: z.coerce.number().int().min(1),
  priceRial: z.coerce.number().int().min(1),
  packagingFeeRial: z.coerce.number().int().min(0).optional(),
  barcode: z.string().trim().max(32).nullable().optional(),
  isActive: z.boolean().optional(),
};
export const createSkuSchema = z.object(skuShape).strict();
export const updateSkuSchema = z.object(skuShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const orderShape = {
  orderNumber: z.string().trim().max(16).optional(),
  customerId: z.string().uuid(),
  shipRecipientName: z.string().trim().min(1).max(128),
  shipRecipientMobile: z.string().trim().regex(/^09[0-9]{9}$/),
  shipProvince: z.string().trim().min(1).max(64),
  shipCity: z.string().trim().min(1).max(64),
  shipLine1: z.string().trim().min(1),
  shipPostalCode: z.string().trim().max(10).nullable().optional(),
  status: z.enum(["pending_payment", "paid", "payment_failed", "fulfilled", "cancelled", "returned"]).optional(),
  subtotalRial: z.coerce.number().int().min(0),
  shippingFeeRial: z.coerce.number().int().min(0).optional(),
  discountRial: z.coerce.number().int().min(0).optional(),
  totalRial: z.coerce.number().int().min(0),
  totalWeightG: z.coerce.number().int().min(0),
};
export const createOrderSchema = z.object(orderShape).strict();
export const updateOrderSchema = z.object(orderShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const paymentShape = {
  orderId: z.string().uuid(),
  provider: z.enum(["zarinpal", "fake"]),
  authority: z.string().trim().max(64).optional(),
  status: z.enum(["pending", "paid", "failed"]).optional(),
  amountRial: z.coerce.number().int().min(1),
  refId: z.string().trim().max(64).nullable().optional(),
  failureReason: z.string().max(2000).nullable().optional(),
};
export const createPaymentSchema = z.object(paymentShape).strict();
export const updatePaymentSchema = z.object(paymentShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const customerShape = {
  mobile: z.string().trim().regex(/^09[0-9]{9}$/, "شماره موبایل باید ۱۱ رقم با پیش‌شماره ۰۹ باشد."),
  displayName: z.string().trim().max(128).nullable().optional(),
};
export const createCustomerSchema = z.object(customerShape).strict();
export const updateCustomerSchema = z.object(customerShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const reviewShape = {
  varietyId: z.string().uuid(),
  customerId: z.string().uuid(),
  orderId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(2000).nullable().optional(),
  isPublished: z.boolean().optional(),
};
export const createReviewSchema = z.object(reviewShape).strict();
export const updateReviewSchema = z.object({
  isPublished: z.boolean().optional(),
  restore: z.boolean().optional(),
}).strict().refine((v) => Object.keys(v).length > 0);

export const returnShape = {
  orderId: z.string().uuid(),
  customerId: z.string().uuid(),
  reason: z.string().trim().min(1),
  status: z.enum(["requested", "approved", "completed", "rejected"]).optional(),
  refundRial: z.coerce.number().int().min(0).nullable().optional(),
  resolutionNote: z.string().trim().max(2000).nullable().optional(),
};
export const createReturnSchema = z.object(returnShape).strict();
export const updateReturnSchema = z.object(returnShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const returnActionSchema = z.object({ resolutionNote: z.string().trim().max(2000).optional() }).strict();
export const emptyActionSchema = z.object({}).strict();

export function validated<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new DomainError("VALIDATION");
  return result.data;
}

/** Stream JSON with an explicit limit, including requests without Content-Length. */
export async function consoleBody(request: Request, siteUrl: string): Promise<unknown> {
  if (request.headers.get("origin") !== new URL(siteUrl).origin) throw new DomainError("FORBIDDEN");
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") throw new DomainError("VALIDATION");
  const maxBytes = 64 * 1024;
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw new DomainError("VALIDATION");
  const reader = request.body?.getReader();
  if (!reader) throw new DomainError("VALIDATION");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { await reader.cancel(); throw new DomainError("VALIDATION"); }
    chunks.push(value);
  }
  const combined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(combined)); } catch { throw new DomainError("VALIDATION"); }
}
