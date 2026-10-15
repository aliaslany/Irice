/**
 * Shipping zones and methods.
 *
 * Rates are Iran Post / Tipax / Freight shaped: a base handling fee plus a per-kg rate,
 * because a 20kg bag is the dominant cost driver, not the box.
 */
import { rial, type Rial } from "../../globals/money";

export type ShippingZoneCode = "tehran" | "north" | "rest_of_country";

export interface ShippingZone {
  code: ShippingZoneCode;
  labelFa: string;
  baseFeeRial: Rial;
  perKgRial: Rial;
}

export const SHIPPING_ZONES: Record<ShippingZoneCode, ShippingZone> = {
  // Same-region delivery from the mill; cheapest by a wide margin.
  north: {
    code: "north",
    labelFa: "شمال کشور (مبدأ)",
    baseFeeRial: rial(150_000),
    perKgRial: rial(8_000),
  },
  tehran: {
    code: "tehran",
    labelFa: "تهران",
    baseFeeRial: rial(250_000),
    perKgRial: rial(12_000),
  },
  rest_of_country: {
    code: "rest_of_country",
    labelFa: "سایر استان‌ها",
    baseFeeRial: rial(350_000),
    perKgRial: rial(16_000),
  },
};

const PROVINCE_ZONE: Record<string, ShippingZoneCode> = {
  گیلان: "north",
  مازندران: "north",
  گلستان: "north",
  تهران: "tehran",
};

/** Map a customer's province to the zone it ships in, defaulting conservatively. */
export function zoneForProvince(province: string): ShippingZone {
  const code = PROVINCE_ZONE[province.trim()] ?? "rest_of_country";
  return SHIPPING_ZONES[code];
}

/** 5 delivery methods required for Iranian rice logistics */
export type ShippingMethodCode = "post" | "tipax" | "courier" | "freight" | "in_person";

export interface ShippingMethodInfo {
  code: ShippingMethodCode;
  titleFa: string;
  subtitleFa: string;
  badgeFa: string;
  estimatedDays: string;
  isFreight?: boolean; // پس‌کرایه
}

export const SHIPPING_METHODS: Record<ShippingMethodCode, ShippingMethodInfo> = {
  post: {
    code: "post",
    titleFa: "ارسال با پست پیشتاز",
    subtitleFa: "پوشش تمام نقاط کشور درب منزل، مناسب بسته‌های ۱ تا ۲۰ کیلوگرم.",
    badgeFa: "پست سراسری",
    estimatedDays: "۲ تا ۴ روز کاری",
  },
  tipax: {
    code: "tipax",
    titleFa: "ارسال با تیپاکس",
    subtitleFa: "تحویل سریع‌تر درب منزل با پیامک رهگیری لحظه‌ای و بیمه بار.",
    badgeFa: "اکسپرس",
    estimatedDays: "۱ تا ۲ روز کاری",
  },
  courier: {
    code: "courier",
    titleFa: "ارسال با پیک شهری / وانت",
    subtitleFa: "تحویل مستقیم در تهران و شهرهای تحت پوشش کارخانه در شمال.",
    badgeFa: "تحویل همان روز",
    estimatedDays: "در همان روز کاری",
  },
  freight: {
    code: "freight",
    titleFa: "ارسال با باربری بین‌شهری (پس‌کرایه)",
    subtitleFa: "اقتصادی‌ترین و مطمئن‌ترین روش برای کیسه‌های سنگین (۳۰، ۵۰ و ۱۰۰+ کیلوگرم)؛ تحویل در پایانه باربری شهر مقصد با پرداخت کرایه در محل پایانه.",
    badgeFa: "ویژه خرید عمده",
    estimatedDays: "۱ تا ۳ روز کاری",
    isFreight: true,
  },
  in_person: {
    code: "in_person",
    titleFa: "تحویل حضوری",
    subtitleFa: "دریافت رایگان مستقیم از انبار مرکزی یا کارخانه شالیکوبی با هماهنگی قبلی.",
    badgeFa: "رایگان",
    estimatedDays: "با هماهنگی قبلی",
  },
};
