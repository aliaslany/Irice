import { z } from "zod";
import { toLatinDigits } from "../../globals/digits";
import { DomainError, isPostgresUniqueViolation } from "../../globals/errors";
export { createBankAccountSchema, updateBankAccountSchema } from "../payments/bank-account-details";

export const CONSOLE_RESOURCES = [
  "varieties", "lots", "skus", "orders", "wholesale_inquiries", "payments", "customers", "reviews", "returns", "users", "auditLogs",
  "home_gallery", "packaging_options", "product_badges", "coupons", "pickup_locations", "guides",
  "shipping_methods", "shipping_zones", "bank_accounts", "settings",
] as const;
export type ConsoleResource = (typeof CONSOLE_RESOURCES)[number];

export function consoleResource(value: string): ConsoleResource {
  const normalized = value.replace(/-/g, "_");
  if (!(CONSOLE_RESOURCES as readonly string[]).includes(normalized)) throw new DomainError("NOT_FOUND");
  return normalized as ConsoleResource;
}

export const uuidSchema = z.string().uuid();
export function consoleId(value: string): string {
  if (value === "default") return value;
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
  wholesale_inquiries: { sorts: ["id", "varietyName", "weightKg", "contactName", "mobile", "status", "createdAt"], filters: ["id", "ids", "q", "status", "isDeleted"], defaultSort: "createdAt" },
  payments: { sorts: ["id", "status", "provider", "amountRial", "requestedAt", "verifiedAt"], filters: ["id", "ids", "q", "status", "provider", "orderId", "isDeleted"], defaultSort: "requestedAt" },
  customers: { sorts: ["id", "mobile", "displayName", "createdAt"], filters: ["id", "ids", "q", "isDeleted"], defaultSort: "createdAt" },
  reviews: { sorts: ["id", "rating", "isPublished", "createdAt"], filters: ["id", "ids", "q", "isPublished", "varietyId", "isDeleted"], defaultSort: "createdAt" },
  returns: { sorts: ["id", "status", "requestedAt", "resolvedAt"], filters: ["id", "ids", "q", "status", "orderId", "customerId", "isDeleted"], defaultSort: "requestedAt" },
  users: { sorts: ["id", "name", "email", "role", "isActive", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "role", "isActive", "isDeleted"], defaultSort: "createdAt" },
  auditLogs: { sorts: ["id", "actorName", "action", "resource", "createdAt"], filters: ["id", "ids", "q", "resource", "actorId", "action", "recordId"], defaultSort: "createdAt" },
  home_gallery: { sorts: ["id", "titleFa", "sortOrder", "isPublished", "createdAt"], filters: ["id", "ids", "q", "isPublished", "mediaType", "isDeleted"], defaultSort: "sortOrder" },
  packaging_options: { sorts: ["id", "nameFa", "weightG", "sortOrder", "isActive", "createdAt"], filters: ["id", "ids", "q", "isActive", "isDeleted"], defaultSort: "sortOrder" },
  product_badges: { sorts: ["id", "titleFa", "sortOrder", "isActive", "createdAt"], filters: ["id", "ids", "q", "isActive", "isDeleted"], defaultSort: "sortOrder" },
  coupons: { sorts: ["id", "code", "discountValue", "usageCount", "expiresAt", "isActive", "createdAt"], filters: ["id", "ids", "q", "isActive", "discountType", "isDeleted"], defaultSort: "createdAt" },
  pickup_locations: { sorts: ["id", "titleFa", "city", "province", "sortOrder", "isActive", "createdAt"], filters: ["id", "ids", "q", "isActive", "city", "province", "isDeleted"], defaultSort: "sortOrder" },
  guides: { sorts: ["id", "slug", "title", "category", "sortOrder", "isPublished", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "isPublished", "category", "isDeleted"], defaultSort: "sortOrder" },
  shipping_methods: { sorts: ["id", "code", "titleFa", "sortOrder", "isActive", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "isActive", "isFreight", "isDeleted"], defaultSort: "sortOrder" },
  shipping_zones: { sorts: ["id", "code", "labelFa", "baseFeeRial", "perKgRial", "sortOrder", "isActive", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "isActive", "isDeleted"], defaultSort: "sortOrder" },
  bank_accounts: { sorts: ["id", "bankName", "accountHolder", "sortOrder", "isActive", "createdAt", "updatedAt"], filters: ["id", "ids", "q", "isActive", "isDeleted"], defaultSort: "sortOrder" },
  settings: { sorts: ["id", "updatedAt", "createdAt"], filters: ["id", "ids", "q"], defaultSort: "id" },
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
  varieties: { grainType: ["long", "medium", "short", "nim_daneh", "laasheh", "sar_laasheh", "makhloot"] },
  lots: { status: ["incoming", "active", "depleted", "quarantined", "archived"] },
  orders: { status: ["pending_payment", "paid", "payment_failed", "fulfilled", "cancelled", "returned"] },
  wholesale_inquiries: { status: ["new", "contacted", "quoted", "closed"] },
  payments: { status: ["pending", "paid", "failed"], provider: ["zarinpal", "fake", "card_to_card", "digipay"] },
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
}, "نشانی تصویر باید HTTPS یا مسیر داخلی سایت باشد.").nullable().or(z.literal("")).transform((v) => (v === "" ? null : v));

const safeGalleryImageUrl = z.string().max(2048).refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//") && !/[\\\u0000-\u0020]/.test(value)) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}, "نشانی تصویر باید HTTPS یا مسیر داخلی سایت باشد.");

export const lotMediaItemSchema = z.object({
  id: z.string().uuid().optional(),
  mediaType: z.enum(["image", "video"], {
    errorMap: () => ({ message: "نوع رسانه باید تصویر یا ویدیو باشد" }),
  }),
  url: z.string().trim().min(5, "وارد کردن آدرس فایل تصویر یا ویدیو الزامی است"),
  thumbnailUrl: z.string().trim().optional().nullable(),
  titleFa: z
    .string()
    .trim()
    .max(128, "عنوان رسانه نمی‌تواند بیشتر از ۱۲۸ کاراکتر باشد")
    .optional()
    .nullable(),
  sortOrder: z.coerce.number().int().default(0),
});

const varietyShape = {
  slug: z.string().min(1).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  nameFa: z.string().trim().min(1).max(128),
  nameEn: z.string().trim().max(128).nullable(),
  grainType: z.enum([
    "long",
    "medium",
    "short",
    "nim_daneh",
    "laasheh",
    "sar_laasheh",
    "makhloot",
  ]),
  isImported: z.boolean(),
  summaryFa: z.string().max(2000).nullable(),
  descriptionFa: z.string().max(30_000).nullable(),
  attributes: z.record(z.string().max(80), z.string().max(2000)).refine((v) => Object.keys(v).length <= 40),
  heroImageUrl: safeImageUrl,
  galleryImageUrls: z.array(safeGalleryImageUrl).default([]),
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
  galleryImageUrls: varietyShape.galleryImageUrls.optional(),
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
  cropCycle: z.enum(["first", "ratoon", "single", "days_120"]),
  grade: z.enum(["momtaz", "darajeh_yek", "darajeh_do", "daneh_shekasteh"]),
  pricePerKgRial: z.coerce.number().int().min(1),
  costPerKgRial: z.coerce.number().int().min(0).nullable().optional(),
  quantityOnHandG: z.coerce.number().int().min(0),
  quantityReservedG: z.coerce.number().int().min(0).optional(),
  moisturePct: z.union([z.string(), z.number()]).nullable().optional(),
  brokenGrainPct: z.union([z.string(), z.number()]).nullable().optional(),
  status: z.enum(["incoming", "active", "depleted", "quarantined", "archived"]),
  notes: z.string().max(2000).nullable().optional(),
  mediaItems: z.array(lotMediaItemSchema).optional(),
};
export const createLotSchema = z.object(lotShape).strict();
export const updateLotSchema = z.object(lotShape).omit({ quantityReservedG: true }).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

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
  shippingMethod: z.string().trim().max(32).nullable().optional(),
  shippingTrackingCode: z.string().trim().max(64).nullable().optional(),
  shippedAt: z.coerce.date().nullable().optional(),
};
export const createOrderSchema = z.object(orderShape).pick({
  orderNumber: true, customerId: true, shipRecipientName: true, shipRecipientMobile: true,
  shipProvince: true, shipCity: true, shipLine1: true, shipPostalCode: true,
}).extend({
  status: z.literal("pending_payment").optional(),
  shipPostalCode: z.string().trim().regex(/^\d{10}$/, "کد پستی باید ۱۰ رقم باشد.").nullable().optional().or(z.literal("")),
  shippingMethod: z.string().trim().min(1).max(32),
  items: z.array(z.object({
    skuId: z.string().uuid(), packs: z.coerce.number().int().min(1).max(1000),
  }).strict()).min(1, "حداقل یک بسته‌بندی به سفارش اضافه کنید.").max(50)
    .refine((items) => new Set(items.map((item) => item.skuId)).size === items.length, "هر بسته‌بندی را تنها یک بار با تعداد دلخواه انتخاب کنید."),
}).strict();
export type CreateConsoleOrderInput = z.infer<typeof createOrderSchema>;
export const updateOrderSchema = z.object(orderShape).omit({
  orderNumber: true, customerId: true, status: true, subtotalRial: true, shippingFeeRial: true,
  discountRial: true, totalRial: true, totalWeightG: true, shippedAt: true,
}).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const fulfillOrderActionSchema = z.object({
  shippingTrackingCode: z.string().trim().max(64).optional(),
  shippingMethod: z.string().trim().max(32).optional(),
  shippingMethodTitle: z.string().trim().max(64).optional(),
}).strict();

export const resendSmsActionSchema = z.object({
  stage: z.enum(["placed", "paid", "shipped", "cancelled", "suspended"]).optional(),
  reason: z.string().trim().max(160).optional(),
}).strict();

export const paymentShape = {
  orderId: z.string().uuid(),
  provider: z.enum(["zarinpal", "fake", "card_to_card", "digipay"]),
  authority: z.string().trim().max(64).optional(),
  status: z.enum(["pending", "paid", "failed"]).optional(),
  amountRial: z.coerce.number().int().min(1),
  refId: z.string().trim().max(64).nullable().optional(),
  failureReason: z.string().max(2000).nullable().optional(),
};
export const createPaymentSchema = z.object({ ...paymentShape,
  provider: z.literal("card_to_card"), status: z.literal("pending").optional(),
  refId: z.string().trim().min(1, "شماره پیگیری واریز را وارد کنید.").max(64),
}).strict();
export const updatePaymentSchema = z.object({ failureReason: paymentShape.failureReason }).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const customerShape = {
  mobile: z.string().trim().regex(/^09[0-9]{9}$/, "شماره موبایل باید ۱۱ رقم با پیش‌شماره ۰۹ باشد."),
  displayName: z.string().trim().max(128).nullable().optional(),
  avatarUrl: safeImageUrl.nullable().optional(),
  email: z.string().trim().max(255).nullable().optional(),
  nationalCode: z.string().trim().regex(/^\d{10}$/, "کد ملی باید ۱۰ رقم باشد.").nullable().optional(),
  bio: z.string().trim().max(2000).nullable().optional(),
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
export const updateReturnSchema = z.object({ reason: returnShape.reason, resolutionNote: returnShape.resolutionNote }).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const returnActionSchema = z.object({ resolutionNote: z.string().trim().max(2000).optional() }).strict();
export const emptyActionSchema = z.object({}).strict();
export const testTelegramActionSchema = z.object({
  botToken: z.string().trim().max(128).nullable().optional(),
  chatId: z.string().trim().max(64).nullable().optional(),
  telegramApiUrl: z.string().trim().url("آدرس معتبر اینترنتی وارد کنید").max(256).nullable().optional(),
}).partial();

/** Gateway correlation is supplied explicitly; reference and amount remain server-owned. */
export const digipayReconciliationSchema = z.object({
  trackingCode: z.string({ required_error: "شماره پیگیری واقعی دیجی‌پی را وارد کنید." }).trim()
    .min(1, "شماره پیگیری واقعی دیجی‌پی را وارد کنید.").max(64)
    .regex(/^\S+$/, "شماره پیگیری نباید فاصله داشته باشد.").transform(toLatinDigits),
  type: z.enum(["0", "11", "5", "13", "24"], {
    errorMap: () => ({ message: "نوع واقعی پرداخت را از گزارش دیجی‌پی انتخاب کنید." }),
  }),
}).strict();
export const paymentVerificationActionSchema = digipayReconciliationSchema.partial();

export const homeGalleryShape = {
  titleFa: z.string().trim().min(2, "عنوان باید حداقل ۲ کاراکتر باشد").max(160),
  mediaType: z.enum(["image", "video"]),
  mediaUrl: z.string().trim().min(5, "لینک فایل تصویر یا ویدیو معتبر نیست"),
  thumbnailUrl: z.string().trim().optional().nullable(),
  descriptionFa: z.string().trim().optional().nullable(),
  sortOrder: z.coerce.number().int().default(0),
  isPublished: z.boolean().default(true),
};
export const createHomeGallerySchema = z.object(homeGalleryShape).strict();
export const updateHomeGallerySchema = z.object(homeGalleryShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const packagingOptionShape = {
  nameFa: z.string().trim().min(2, "نام بسته‌بندی باید حداقل ۲ کاراکتر باشد").max(128),
  weightG: z.coerce.number().int().min(1, "وزن بسته نمی‌تواند کمتر از ۱ گرم باشد").max(100000, "وزن بسته حداکثر ۱۰۰ کیلوگرم است"),
  bagMaterialFa: z.string().trim().min(2, "جنس کیسه را مشخص کنید").default("کیسه متقال سنتی"),
  defaultPackagingFeeRial: z.coerce.number().int().min(0, "هزینه بسته‌بندی نمی‌تواند منفی باشد").default(0),
  defaultPackagingFeeToman: z.coerce.number().int().min(0).optional(),
  sortOrder: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
};
export const createPackagingOptionSchema = z.object(packagingOptionShape).strict();
export const updatePackagingOptionSchema = z.object(packagingOptionShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const productBadgeShape = {
  titleFa: z.string().trim().min(2, "عنوان نشان باید حداقل ۲ کاراکتر باشد").max(128),
  subtitleFa: z.string().trim().min(4, "توضیح زیرعنوان باید حداقل ۴ کاراکتر باشد").max(256),
  iconEmoji: z.string().trim().min(1, "انتخاب آیکون/ایموجی الزامی است").max(16).default("🌾"),
  sortOrder: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
};
export const createProductBadgeSchema = z.object(productBadgeShape).strict();
export const updateProductBadgeSchema = z.object(productBadgeShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const couponShape = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, "کد تخفیف باید حداقل ۳ کاراکتر باشد")
    .max(64)
    .regex(/^[A-Z0-9_-]+$/, "کد تخفیف فقط می‌تواند شامل حروف انگلیسی بزرگ، اعداد و خط تیره باشد"),
  discountType: z.enum(["percentage", "fixed_toman"]),
  discountValue: z.coerce.number().int().min(1, "مقدار تخفیف باید بزرگتر از صفر باشد"),
  maxDiscountToman: z.coerce.number().int().min(1000).optional().nullable(),
  minOrderToman: z.coerce.number().int().min(0).default(0),
  usageLimit: z.coerce.number().int().min(1).optional().nullable(),
  expiresAt: z.union([z.string(), z.date()]).optional().nullable(),
  isActive: z.boolean().default(true),
};
export const couponValidationRefinement = z.object(couponShape).strict().superRefine((val, ctx) => {
  if (val.discountType === "percentage" && val.discountValue > 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["discountValue"],
      message: "درصد تخفیف نمی‌تواند بیشتر از ۱۰۰٪ باشد",
    });
  }
  if (val.discountType === "fixed_toman" && val.discountValue < 1000) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["discountValue"],
      message: "مبلغ تخفیف ثابت نمی‌تواند کمتر از ۱,۰۰۰ تومان باشد",
    });
  }
});
export const createCouponSchema = couponValidationRefinement;
export const updateCouponSchema = z.object(couponShape).partial().extend({ restore: z.boolean().optional() }).strict()
  .refine((v) => Object.keys(v).length > 0)
  .superRefine((val, ctx) => {
    if (val.discountType === "percentage" && val.discountValue !== undefined && val.discountValue > 100) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["discountValue"], message: "درصد تخفیف نمی‌تواند بیشتر از ۱۰۰٪ باشد" });
    }
    if (val.discountType === "fixed_toman" && val.discountValue !== undefined && val.discountValue < 1000) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["discountValue"], message: "مبلغ تخفیف ثابت نمی‌تواند کمتر از ۱,۰۰۰ تومان باشد" });
    }
  });

export const pickupLocationInventoryItemSchema = z.object({
  lotId: z.string().uuid("شناسه محموله معتبر نیست"),
  lotCode: z.string().optional(),
  varietyNameFa: z.string().optional(),
  quantityOnHandG: z.coerce.number().int().min(0, "موجودی نمی‌تواند منفی باشد").default(0),
});

export const pickupLocationShape = {
  titleFa: z.string().trim().min(3, "عنوان مرکز باید حداقل ۳ کاراکتر باشد"),
  addressFa: z.string().trim().min(10, "نشانی دقیق مرکز باید حداقل ۱۰ کاراکتر باشد"),
  city: z.string().trim().min(2, "نام شهر الزامی است"),
  province: z.string().trim().min(2, "نام استان الزامی است"),
  phone: z.string().trim().regex(/^0\d{9,10}$/, "شماره تماس باید ۱۱ رقم و با صفر شروع شود (مثال: 09917540350)"),
  operatingHoursFa: z.string().trim().min(3, "ساعات کاری مرکز را وارد کنید"),
  estimatedReadyTimeFa: z.string().trim().min(2, "زمان تخمینی تحویل را وارد کنید").default("تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش"),
  mapUrl: z.string().trim().optional().nullable().or(z.literal("")),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
  inventory: z.array(pickupLocationInventoryItemSchema).optional(),
};
export const createPickupLocationSchema = z.object(pickupLocationShape).strict();
export const updatePickupLocationSchema = z.object(pickupLocationShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

export const guideShape = {
  slug: z.string().trim().min(2, "شناسه آدرس (اسلاگ) الزامی است").regex(/^[a-z0-9-]+$/, "اسلاگ باید شامل حروف کوچک انگلیسی، اعداد یا خط تیره باشد"),
  title: z.string().trim().min(3, "عنوان مقاله الزامی است و حداقل ۳ کاراکتر است"),
  summary: z.string().trim().min(10, "خلاصه مقاله باید حداقل ۱۰ کاراکتر باشد"),
  category: z.string().trim().min(2, "دسته‌بندی مقاله الزامی است"),
  content: z.string().nullable().optional(),
  heroImageUrl: safeImageUrl.nullable().optional(),
  galleryImageUrls: z.array(safeGalleryImageUrl).default([]).optional(),
  sections: z.array(z.object({
    heading: z.string().trim(),
    paragraphs: z.array(z.string().trim()),
    bullets: z.array(z.string().trim()).optional(),
  })).optional(),
  relatedSlugs: z.array(z.string()).optional(),
  sortOrder: z.coerce.number().int().default(0),
  isPublished: z.boolean().default(true),
};
export const createGuideSchema = z.object(guideShape).strict();
export const updateGuideSchema = z.object(guideShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

const shippingMethodShape = {
  code: z.string().min(1).max(32),
  titleFa: z.string().min(1).max(160),
  subtitleFa: z.string().min(1),
  badgeFa: z.string().min(1).max(64),
  estimatedDays: z.string().min(1).max(64),
  extraBaseFeeRial: z.coerce.number().int().nonnegative().default(0),
  extraPerKgRial: z.coerce.number().int().nonnegative().default(0),
  freeShippingThresholdRial: z.coerce.number().int().nonnegative().nullable().optional(),
  isFreight: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
};
export const createShippingMethodSchema = z.object(shippingMethodShape).strict();
export const updateShippingMethodSchema = z.object(shippingMethodShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

const shippingZoneShape = {
  code: z.string().min(1).max(32),
  labelFa: z.string().min(1).max(160),
  provincesFa: z.string().min(1),
  baseFeeRial: z.coerce.number().int().nonnegative().default(0),
  perKgRial: z.coerce.number().int().nonnegative().default(0),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
};
export const createShippingZoneSchema = z.object(shippingZoneShape).strict();
export const updateShippingZoneSchema = z.object(shippingZoneShape).partial().extend({ restore: z.boolean().optional() }).strict().refine((v) => Object.keys(v).length > 0);

// Compatibility export
export const couponSchema = couponValidationRefinement;
export const packagingOptionSchema = z.object(packagingOptionShape);
export const pickupLocationSchema = z.object(pickupLocationShape);
export const productBadgeSchema = z.object(productBadgeShape);
export const homeGallerySchema = z.object(homeGalleryShape);
export const guideSchema = z.object(guideShape);
export const shippingMethodSchema = z.object(shippingMethodShape);
export const shippingZoneSchema = z.object(shippingZoneShape);

export const updateWholesaleInquirySchema = z.object({
  status: z.enum(["new", "contacted", "quoted", "closed"]).optional(),
  adminNote: z.string().trim().max(1000).nullable().optional(),
  restore: z.boolean().optional(),
}).strict().refine((v) => Object.keys(v).length > 0);

export const updateStoreSettingsSchema = z.object({
  onlinePaymentEnabled: z.boolean().optional(),
  onlinePaymentTitleFa: z.string().trim().min(1).max(160).optional(),
  onlinePaymentDescriptionFa: z.string().trim().max(1000).nullable().optional(),
  onlinePaymentMerchantId: z.string().trim().max(128).nullable().optional(),
  onlinePaymentSandbox: z.boolean().optional(),
  onlinePaymentMinAmountRial: z.coerce.number().int().nonnegative().nullable().optional(),
  onlinePaymentMaxAmountRial: z.coerce.number().int().nonnegative().nullable().optional(),

  cardToCardEnabled: z.boolean().optional(),
  cardToCardTitleFa: z.string().trim().min(1).max(160).optional(),
  cardToCardDescriptionFa: z.string().trim().max(1000).nullable().optional(),
  cardToCardReservationHours: z.coerce.number().int().min(1).max(168).optional(),
  cardToCardMinAmountRial: z.coerce.number().int().nonnegative().nullable().optional(),
  cardToCardMaxAmountRial: z.coerce.number().int().nonnegative().nullable().optional(),

  installmentsEnabled: z.boolean().optional(),
  installmentsTitleFa: z.string().trim().min(1).max(160).optional(),
  installmentsDescriptionFa: z.string().trim().max(1000).nullable().optional(),
  installmentsProvider: z.string().trim().min(1).max(32).optional(),
  installmentsMinAmountRial: z.coerce.number().int().nonnegative().nullable().optional(),
  installmentsMaxAmountRial: z.coerce.number().int().nonnegative().nullable().optional(),
  digipayClientId: z.string().trim().max(128).nullable().optional(),
  digipayClientSecret: z.string().trim().max(256).nullable().optional(),
  digipayUsername: z.string().trim().max(128).nullable().optional(),
  digipayPassword: z.string().trim().max(128).nullable().optional(),
  digipaySellerId: z.string().trim().max(128).nullable().optional(),
  digipaySupplierId: z.string().trim().max(128).nullable().optional(),
  digipayCategoryId: z.string().trim().max(128).nullable().optional(),

  telegramNotifyEnabled: z.boolean().optional(),
  telegramBotToken: z.string().trim().max(128).nullable().optional(),
  telegramChatId: z.string().trim().max(64).nullable().optional(),
  telegramApiUrl: z.string().trim().url("آدرس معتبر وارد کنید (شامل http:// یا https://)").max(256).nullable().optional(),
  telegramNotifyOnNewOrder: z.boolean().optional(),
  telegramNotifyOnPaid: z.boolean().optional(),
  telegramNotifyOnReceiptUploaded: z.boolean().optional(),
  telegramNotifyOnReturnRequest: z.boolean().optional(),
  telegramNewOrderTemplate: z.string().trim().max(4000).nullable().optional(),
  telegramPaidTemplate: z.string().trim().max(4000).nullable().optional(),
  telegramReceiptTemplate: z.string().trim().max(4000).nullable().optional(),
  telegramReturnTemplate: z.string().trim().max(4000).nullable().optional(),
}).partial();

export class ValidationErrorWithIssues extends DomainError {
  public issues: z.ZodIssue[];
  constructor(issues: z.ZodIssue[]) {
    super("VALIDATION");
    this.issues = issues;
  }
}

export function formatZodErrorsForReactAdmin(error: z.ZodError | z.ZodIssue[]): {
  message: string;
  errors: Record<string, string>;
} {
  const issues = Array.isArray(error) ? error : error.issues;
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const fieldPath = issue.path.join(".") || "root";
    if (!errors[fieldPath]) {
      errors[fieldPath] = issue.message;
    }
  }
  const firstError = issues[0]?.message ?? "لطفاً خطاهای مشخص‌شده در فرم را برطرف نمایید.";
  return {
    message: `خطای اعتبارسنجی: ${firstError}`,
    errors,
  };
}

export function uniqueViolationToValidationError(
  resource: string,
  error: unknown
): ValidationErrorWithIssues | null {
  if (!isPostgresUniqueViolation(error)) return null;

  const raw = (error as any)?.cause ?? error;
  const detail = String(raw?.detail || "");
  const constraint = String(raw?.constraint || raw?.constraint_name || "");

  let field = "root";
  let message = "این مقدار قبلاً در سیستم ثبت شده است و باید یکتا باشد.";

  if (constraint.includes("skus_lot_pack") || (detail.includes("lot_id") && detail.includes("pack_size_g"))) {
    field = "packSizeG";
    message = "این وزن بسته قبلاً برای این محموله تعریف شده است. لطفاً وزن دیگری تعیین کنید.";
  } else if (constraint.includes("weight_g") || detail.includes("weight_g")) {
    field = "weightG";
    message = "این وزن بسته‌بندی قبلاً تعریف شده است. در صورت نیاز می‌توانید آن را در لیست بسته‌بندی‌ها ویرایش یا بازیابی کنید.";
  } else if (constraint.includes("code") || detail.includes("code")) {
    field = "code";
    message = resource === "coupons"
      ? "این کد تخفیف قبلاً ثبت شده است. لطفاً کد دیگری وارد کنید."
      : resource === "lots"
      ? "این کد محموله قبلاً در سیستم ثبت شده است. لطفاً کد دیگری وارد کنید."
      : resource === "shipping_methods"
      ? "این کد روش ارسال قبلاً ثبت شده است. لطفاً کد دیگری وارد کنید."
      : resource === "shipping_zones"
      ? "این کد منطقه ارسال قبلاً ثبت شده است. لطفاً کد دیگری وارد کنید."
      : "این کد قبلاً ثبت شده است. لطفاً کد دیگری وارد کنید.";
  } else if (constraint.includes("slug") || detail.includes("slug")) {
    field = "slug";
    message = "این اسلاگ (شناسه یکتای آدرس) قبلاً استفاده شده است.";
  } else if (constraint.includes("mobile") || detail.includes("mobile")) {
    field = "mobile";
    message = "این شماره موبایل قبلاً در سیستم ثبت شده است.";
  } else if (constraint.includes("email") || detail.includes("email")) {
    field = "email";
    message = "این نشانی ایمیل قبلاً در سیستم ثبت شده است.";
  } else if (constraint.includes("location_lot") || detail.includes("lot_id")) {
    field = "lotId";
    message = "موجودی این محموله برای این مرکز قبلاً ثبت شده است.";
  } else if (constraint.includes("order_number") || detail.includes("order_number")) {
    field = "orderNumber";
    message = "این شماره سفارش قبلاً در سیستم ثبت شده است.";
  } else {
    const match = detail.match(/Key \((.+?)\)=/);
    if (match && match[1]) {
      const col = match[1];
      field = col.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
      message = `مقدار وارد شده برای فیلد «${field}» تکراری است و قبلاً ثبت شده است.`;
    }
  }

  const issue: z.ZodIssue = {
    code: z.ZodIssueCode.custom,
    path: field === "root" ? [] : [field],
    message,
  };

  return new ValidationErrorWithIssues([issue]);
}

export function validated<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ValidationErrorWithIssues(result.error.issues);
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
