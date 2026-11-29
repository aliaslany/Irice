import { toLatinDigits, toPersianDigits } from "../../globals/digits";

export const WHOLESALE_TELEGRAM_USERNAME = "aliaslanik";
export const WHOLESALE_MIN_WEIGHT_KG = 100;
export const WHOLESALE_QUICK_WEIGHTS_KG = [100, 200, 500, 1000] as const;
export const WHOLESALE_MIXED_OPTION = "چند رقم ترکیبی / مشاوره انتخاب برنج عمده";

export interface WholesaleTelegramInput {
  varietyName: string;
  weightKg?: number | null | undefined;
  contactName?: string | null | undefined;
  mobile?: string | null | undefined;
  city?: string | null | undefined;
  notes?: string | null | undefined;
}

export interface WholesaleTelegramLinks {
  /** Direct native app scheme to launch Telegram app immediately with pre-filled chat. */
  appUrl: string;
  /** Standard HTTPS t.me fallback URL. */
  webUrl: string;
  /** Pre-filled Persian message ready to send to @aliaslanik. */
  message: string;
}

/** Normalize an Iranian mobile number (accepts Persian/Arabic digits, spaces, +98). */
export function normalizeIranianMobile(raw: string): string {
  const digits = toLatinDigits(raw).replace(/[\s\-()]/g, "");
  if (digits.startsWith("+98")) return `0${digits.slice(3)}`;
  if (digits.startsWith("0098")) return `0${digits.slice(4)}`;
  if (/^98\d{10}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
}

/** Parse positive integer kg from Persian/Arabic/Latin input, returning null if invalid. */
export function parseWholesaleWeightKg(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.floor(raw) : null;
  }
  const clean = toLatinDigits(String(raw ?? "")).replace(/[٬,\s]/g, "").trim();
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isSafeInteger(n) ? n : null;
}

/** Build the pre-filled Persian wholesale request text for @aliaslanik. */
export function buildWholesaleTelegramMessage(input: WholesaleTelegramInput): string {
  const variety = input.varietyName.trim() || WHOLESALE_MIXED_OPTION;
  const safeWeight =
    input.weightKg && Number.isFinite(input.weightKg) && input.weightKg >= WHOLESALE_MIN_WEIGHT_KG
      ? Math.floor(input.weightKg)
      : WHOLESALE_MIN_WEIGHT_KG;

  const lines = [
    "سلام وقت بخیر",
    "درخواست استعلام قیمت و خرید عمده از سایت از دست (azdast.ir):",
    "",
    `• محصول: ${variety}`,
    `• وزن درخواستی: ${toPersianDigits(String(safeWeight))} کیلوگرم`,
  ];

  const city = input.city?.trim();
  const contactName = input.contactName?.trim();
  const mobile = input.mobile?.trim();
  const notes = input.notes?.trim();

  if (city) lines.push(`• شهر مقصد: ${city}`);
  if (contactName) lines.push(`• نام / مجموعه: ${contactName}`);
  if (mobile) lines.push(`• شماره تماس: ${mobile}`);
  if (notes) lines.push(`• توضیحات: ${notes}`);

  lines.push("", "لطفاً قیمت عمده و شرایط ارسال با باربری را اعلام بفرمایید.");
  return lines.join("\n");
}

/** Generate both `tg://` direct app URI and `https://t.me` fallback URL for @aliaslanik. */
export function buildWholesaleTelegramLinks(input: WholesaleTelegramInput): WholesaleTelegramLinks {
  const message = buildWholesaleTelegramMessage(input);
  const encoded = encodeURIComponent(message);
  return {
    appUrl: `tg://resolve?domain=${WHOLESALE_TELEGRAM_USERNAME}&text=${encoded}`,
    webUrl: `https://t.me/${WHOLESALE_TELEGRAM_USERNAME}?text=${encoded}`,
    message,
  };
}
