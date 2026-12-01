/**
 * Database queries and dynamic resolution for shipping methods and zones.
 *
 * Administrators configure methods (enable/disable, fees, thresholds) and
 * zone pricing (base fee, per kg, provinces) from the admin console.
 * Empty active configurations stay empty. Initial defaults are seeded into
 * the database, never silently reinstated while serving customer orders.
 */
import { and, asc, eq, isNull } from "drizzle-orm";
import {
  shippingMethods,
  shippingZones,
  type ShippingMethodRow,
  type ShippingZoneRow,
} from "../../db/schema/shipping";
import { addRial, mulRatioRial, rial, subRial, RIAL_PER_TOMAN, type Rial } from "../../globals/money";
import { GRAMS_PER_KG, type Grams } from "../../globals/weight";
import { DomainError } from "../../globals/errors";
import {
  type ShippingMethodCode,
  type ShippingMethodInfo,
  type ShippingZone,
} from "./zones";
import type { ShippingQuote } from "./rate";

/** Initial shipping records for explicit database setup/seed operations. */
export const DEFAULT_SHIPPING_METHOD_ROWS: Array<Omit<ShippingMethodRow, "id" | "createdAt" | "updatedAt" | "deletedAt">> = [
  {
    code: "post",
    titleFa: "ارسال با پست پیشتاز",
    subtitleFa: "پوشش تمام نقاط کشور درب منزل، مناسب بسته‌های ۱ تا ۲۰ کیلوگرم.",
    badgeFa: "پست سراسری",
    estimatedDays: "۲ تا ۴ روز کاری",
    extraBaseFeeRial: 0,
    extraPerKgRial: 0,
    freeShippingThresholdRial: null,
    isFreight: false,
    isActive: true,
    sortOrder: 1,
  },
  {
    code: "tipax",
    titleFa: "ارسال با تیپاکس",
    subtitleFa: "تحویل سریع‌تر درب منزل با پیامک رهگیری لحظه‌ای و بیمه بار.",
    badgeFa: "اکسپرس",
    estimatedDays: "۱ تا ۲ روز کاری",
    extraBaseFeeRial: 80_000,
    extraPerKgRial: 4_000,
    freeShippingThresholdRial: null,
    isFreight: false,
    isActive: true,
    sortOrder: 2,
  },
  {
    code: "courier",
    titleFa: "ارسال با پیک شهری / وانت",
    subtitleFa: "تحویل مستقیم در تهران و شهرهای تحت پوشش کارخانه در شمال.",
    badgeFa: "تحویل همان روز",
    estimatedDays: "در همان روز کاری",
    extraBaseFeeRial: 50_000,
    extraPerKgRial: 0,
    freeShippingThresholdRial: null,
    isFreight: false,
    isActive: true,
    sortOrder: 3,
  },
  {
    code: "freight",
    titleFa: "ارسال با باربری بین‌شهری (پس‌کرایه)",
    subtitleFa: "اقتصادی‌ترین و مطمئن‌ترین روش برای کیسه‌های سنگین (۳۰، ۵۰ و ۱۰۰+ کیلوگرم)؛ تحویل در پایانه باربری شهر مقصد با پرداخت کرایه در محل پایانه.",
    badgeFa: "ویژه خرید عمده",
    estimatedDays: "۱ تا ۳ روز کاری",
    extraBaseFeeRial: 0,
    extraPerKgRial: 0,
    freeShippingThresholdRial: null,
    isFreight: true,
    isActive: true,
    sortOrder: 4,
  },
  {
    code: "in_person",
    titleFa: "تحویل حضوری",
    subtitleFa: "دریافت رایگان مستقیم از انبار مرکزی یا کارخانه شالیکوبی با هماهنگی قبلی.",
    badgeFa: "رایگان",
    estimatedDays: "با هماهنگی قبلی",
    extraBaseFeeRial: 0,
    extraPerKgRial: 0,
    freeShippingThresholdRial: null,
    isFreight: false,
    isActive: true,
    sortOrder: 5,
  },
];

/** Initial shipping zones for explicit database setup/seed operations. */
export const DEFAULT_SHIPPING_ZONE_ROWS: Array<Omit<ShippingZoneRow, "id" | "createdAt" | "updatedAt" | "deletedAt">> = [
  {
    code: "north",
    labelFa: "شمال کشور (مبدأ)",
    provincesFa: "گیلان، مازندران، گلستان",
    baseFeeRial: 150_000,
    perKgRial: 8_000,
    isActive: true,
    sortOrder: 1,
  },
  {
    code: "tehran",
    labelFa: "تهران",
    provincesFa: "تهران",
    baseFeeRial: 250_000,
    perKgRial: 12_000,
    isActive: true,
    sortOrder: 2,
  },
  {
    code: "rest_of_country",
    labelFa: "سایر استان‌ها",
    provincesFa: "سایر استان‌ها",
    baseFeeRial: 350_000,
    perKgRial: 16_000,
    isActive: true,
    sortOrder: 3,
  },
];

async function getDbClient() {
  const client = await import("../../db/client");
  return client.db;
}

/** Get all active shipping methods for the storefront checkout */
export async function getActiveShippingMethods(): Promise<ShippingMethodRow[]> {
  const db = await getDbClient();
  return db.select().from(shippingMethods)
    .where(and(eq(shippingMethods.isActive, true), isNull(shippingMethods.deletedAt)))
    .orderBy(asc(shippingMethods.sortOrder));
}

/** Get all active shipping zones with their live rates */
export async function getActiveShippingZones(): Promise<ShippingZoneRow[]> {
  const db = await getDbClient();
  return db.select().from(shippingZones)
    .where(and(eq(shippingZones.isActive, true), isNull(shippingZones.deletedAt)))
    .orderBy(asc(shippingZones.sortOrder));
}

function normalizeProvince(province: string): string {
  return province.normalize("NFKC").replace(/[يى]/g, "ی").replace(/ك/g, "ک")
    .replace(/[\u200c\u200d]/g, " ").replace(/\s+/g, " ").trim();
}

/** Find corresponding zone for a customer's province */
export function matchZoneForProvince(
  province: string,
  zones: ShippingZoneRow[],
): ShippingZoneRow {
  const cleanProvince = normalizeProvince(province);
  if (!cleanProvince) throw new DomainError("VALIDATION", "Shipping province is required", { field: "province" });
  for (const zone of zones) {
    if (!zone.isActive || zone.deletedAt || zone.code === "rest_of_country") continue;
    const provinceList = zone.provincesFa
      .split(/[،,;؛\n]+/)
      .map(normalizeProvince)
      .filter(Boolean);
    if (provinceList.includes(cleanProvince)) {
      return zone;
    }
  }

  const restOfCountry = zones.find((z) => z.code === "rest_of_country" && z.isActive && !z.deletedAt);
  if (restOfCountry) return restOfCountry;
  throw new DomainError("VALIDATION", "Shipping is not available for this province", { field: "province", province: cleanProvince });
}

/** Resolve the lowest active free-shipping threshold for standard shipping methods, or global fallback. */
export function resolveEffectiveFreeShippingThresholdRial(
  methods: ReadonlyArray<Pick<ShippingMethodRow, "code" | "isActive" | "isFreight" | "freeShippingThresholdRial">>,
  globalFreeShippingThresholdRial: Rial = rial(0),
): Rial {
  const positiveThresholds = methods
    .filter((m) => m.isActive !== false && m.code !== "in_person" && !m.isFreight && m.freeShippingThresholdRial != null && m.freeShippingThresholdRial > 0)
    .map((m) => Number(m.freeShippingThresholdRial));
  if (positiveThresholds.length > 0) {
    return rial(Math.min(...positiveThresholds));
  }
  return globalFreeShippingThresholdRial;
}

export interface DynamicShippingQuoteInput {
  totalWeightG: Grams;
  zone: ShippingZoneRow | ShippingZone;
  method?: ShippingMethodRow | ShippingMethodInfo | ShippingMethodCode | undefined;
  subtotalRial: Rial;
  globalFreeShippingThresholdRial?: Rial;
}

/** Calculate shipping quote taking method extras and zone rates into account */
export function calculateDynamicShippingQuote(input: DynamicShippingQuoteInput): ShippingQuote {
  const { totalWeightG, zone, method, subtotalRial, globalFreeShippingThresholdRial = rial(0) } = input;

  const methodCode = typeof method === "string" ? method : (method?.code ?? "post");
  const isFreight = typeof method === "object" && method !== null ? Boolean(method.isFreight) : methodCode === "freight";
  const extraBaseFee = (typeof method === "object" && method !== null && "extraBaseFeeRial" in method)
    ? Number(method.extraBaseFeeRial) : methodCode === "tipax" ? 80_000 : methodCode === "courier" ? 50_000 : 0;
  const extraPerKg = (typeof method === "object" && method !== null && "extraPerKgRial" in method)
    ? Number(method.extraPerKgRial) : methodCode === "tipax" ? 4_000 : 0;
  const methodFreeThreshold = (typeof method === "object" && method !== null && "freeShippingThresholdRial" in method && method.freeShippingThresholdRial != null)
    ? rial(Number(method.freeShippingThresholdRial))
    : null;

  // In-person pickup is always free
  if (methodCode === "in_person") {
    return { feeRial: rial(0), isFree: true, remainingToFreeRial: null };
  }

  // Freight is paid at terminal
  if (isFreight) {
    return { feeRial: rial(0), isFree: true, isFreight: true, remainingToFreeRial: null };
  }

  // Base fee and per-kg rate
  let baseFee = rial(zone.baseFeeRial);
  let perKg = rial(zone.perKgRial);

  baseFee = addRial(baseFee, rial(extraBaseFee));
  perKg = addRial(perKg, rial(extraPerKg));

  const rawFee = addRial(
    baseFee,
    mulRatioRial(perKg, totalWeightG, GRAMS_PER_KG, "ceil"),
  );

  // In Iranian commerce, all customer fees must resolve to whole Tomans (multiples of 10 Rials)
  const normalizedFee = rial(Math.ceil(rawFee / RIAL_PER_TOMAN) * RIAL_PER_TOMAN);

  const effectiveThreshold = methodFreeThreshold !== null && methodFreeThreshold > 0
    ? methodFreeThreshold
    : globalFreeShippingThresholdRial;

  const qualifiesForFree = effectiveThreshold > 0 && subtotalRial >= effectiveThreshold;
  const feeRial = qualifiesForFree ? rial(0) : normalizedFee;

  const remainingToFreeRial =
    effectiveThreshold > 0 && !qualifiesForFree
      ? subRial(effectiveThreshold, subtotalRial)
      : null;

  return { feeRial, isFree: qualifiesForFree, remainingToFreeRial };
}
