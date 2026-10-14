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
  varieties: { sorts: ["id", "slug", "nameFa", "sortOrder", "isPublished", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "isPublished", "grainType"], defaultSort: "sortOrder" },
  lots: { sorts: ["id", "code", "harvestYear", "pricePerKgRial", "quantityOnHandG", "quantityReservedG", "status", "createdAt"], filters: ["id", "ids", "q", "status", "varietyId"], defaultSort: "createdAt" },
  skus: { sorts: ["id", "packSizeG", "priceRial", "isActive", "createdAt"], filters: ["id", "ids", "q", "isActive", "lotId"], defaultSort: "createdAt" },
  orders: { sorts: ["id", "orderNumber", "status", "totalRial", "createdAt", "paidAt", "fulfilledAt"], filters: ["id", "ids", "q", "status", "customerId"], defaultSort: "createdAt" },
  payments: { sorts: ["id", "status", "provider", "amountRial", "requestedAt", "verifiedAt"], filters: ["id", "ids", "q", "status", "provider", "orderId"], defaultSort: "requestedAt" },
  customers: { sorts: ["id", "mobile", "displayName", "createdAt"], filters: ["id", "ids", "q"], defaultSort: "createdAt" },
  reviews: { sorts: ["id", "rating", "isPublished", "createdAt"], filters: ["id", "ids", "q", "isPublished", "varietyId"], defaultSort: "createdAt" },
  returns: { sorts: ["id", "status", "requestedAt", "resolvedAt"], filters: ["id", "ids", "q", "status", "orderId", "customerId"], defaultSort: "requestedAt" },
  users: { sorts: ["id", "name", "email", "role", "isActive", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "role", "isActive"], defaultSort: "createdAt" },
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
  sortOrder: z.number().int().min(-10000).max(10000),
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
export const updateVarietySchema = z.object(varietyShape).partial().strict().refine((v) => Object.keys(v).length > 0);
export const updateReviewSchema = z.object({ isPublished: z.boolean() }).strict();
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
