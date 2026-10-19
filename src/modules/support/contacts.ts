import { toLatinDigits } from "../../globals/digits";

export interface SupportContact {
  kind: "email" | "phone" | "whatsapp";
  label: string;
  value: string;
  href: string;
}

export interface SupportContacts {
  channels: SupportContact[];
  hours?: string;
}

type ContactSource = Record<string, string | undefined>;

/** Public business contact supplied by the store owner; an env value can override it. */
const DEFAULT_SUPPORT_PHONE = "09917540350";
const DEFAULT_SUPPORT_PHONE_SECONDARY = "09922434338";
const DEFAULT_SUPPORT_EMAIL = "info@azdast.ir";

export const BRAND_NAME_FA = "از دست";

export const SUPPORT_CONTACTS = {
  phonePrimary: DEFAULT_SUPPORT_PHONE,
  phonePrimaryFa: "۰۹۹۱۷۵۴۰۳۵۰",
  phonePrimaryTel: `tel:${DEFAULT_SUPPORT_PHONE}`,

  phoneSecondary: DEFAULT_SUPPORT_PHONE_SECONDARY,
  phoneSecondaryFa: "۰۹۹۲۲۴۳۴۳۳۸",
  phoneSecondaryTel: `tel:${DEFAULT_SUPPORT_PHONE_SECONDARY}`,

  hoursFa: "همه‌روزه از ۸ صبح تا ۹ شب",
  email: DEFAULT_SUPPORT_EMAIL,
  social: {
    basalamUrl: "https://basalam.com/azdast",
    instagramUrl: "https://instagram.com/p/DegvvG2CI7o?exln=MTB4OHB0NXV5eDRjcw==",
  },
} as const;

function cleanValue(raw: string | undefined, maxLength: number): string | null {
  if (!raw || /[\u0000-\u001f\u007f]/u.test(raw)) return null;
  const value = raw.trim();
  return value.length > 0 && value.length <= maxLength ? value : null;
}

function normalizeEmail(raw: string | undefined): string | null {
  const value = cleanValue(raw, 254);
  if (!value) return null;
  const parts = value.split("@");
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  if (
    !local ||
    !domain ||
    local.length > 64 ||
    !/^[a-z0-9._%+-]+$/i.test(local) ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..")
  ) return null;

  const labels = domain.split(".");
  if (
    labels.length < 2 ||
    labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
    !/^[a-z]{2,63}$/i.test(labels[labels.length - 1] ?? "")
  ) return null;

  return `${local}@${domain.toLowerCase()}`;
}

/** Accept local Iranian numbers or explicit international numbers; produce E.164. */
function normalizePhone(raw: string | undefined): string | null {
  const value = cleanValue(raw, 64);
  if (!value) return null;
  let number = toLatinDigits(value);
  if (!/^[+0-9 ()-]+$/.test(number)) return null;
  number = number.replace(/[ ()-]/g, "");
  if (number.startsWith("00")) number = `+${number.slice(2)}`;
  else if (/^0[1-9]\d{9}$/.test(number)) number = `+98${number.slice(1)}`;
  else if (/^98[1-9]\d{9}$/.test(number)) number = `+${number}`;
  else if (/^9\d{9}$/.test(number)) number = `+98${number}`;

  if (!/^\+[1-9]\d{7,14}$/.test(number)) return null;
  if (number.startsWith("+98") && !/^\+98[1-9]\d{9}$/.test(number)) return null;
  return number;
}

/** Only publish validated contact values, never raw configuration or arbitrary URLs. */
export function getSupportContacts(source: ContactSource = process.env): SupportContacts {
  const channels: SupportContact[] = [];
  const email = normalizeEmail(source.SUPPORT_EMAIL ?? DEFAULT_SUPPORT_EMAIL);
  const phone = normalizePhone(source.SUPPORT_PHONE ?? DEFAULT_SUPPORT_PHONE);
  const phoneSecondary = normalizePhone(source.SUPPORT_PHONE_SECONDARY ?? DEFAULT_SUPPORT_PHONE_SECONDARY);
  const whatsapp = normalizePhone(source.SUPPORT_WHATSAPP);

  if (email) {
    channels.push({
      kind: "email",
      label: "ایمیل",
      value: email,
      href: `mailto:${encodeURIComponent(email).replace("%40", "@")}`,
    });
  }
  if (phone) channels.push({ kind: "phone", label: "تماس تلفنی", value: phone, href: `tel:${phone}` });
  if (phoneSecondary) channels.push({ kind: "phone", label: "شماره دوم پشتیبانی", value: phoneSecondary, href: `tel:${phoneSecondary}` });
  if (whatsapp) {
    channels.push({
      kind: "whatsapp",
      label: "واتساپ",
      value: whatsapp,
      href: `https://wa.me/${whatsapp.slice(1)}`,
    });
  }

  const hours = channels.length > 0 ? cleanValue(source.SUPPORT_HOURS, 160) : null;
  return { channels, ...(hours ? { hours } : {}) };
}
