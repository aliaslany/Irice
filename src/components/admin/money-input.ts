export type StoredMoneyUnit = "rial" | "toman";

export function normalizeMoneyDigits(value: string): string {
  return value.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/[,٬\s]/g, "").replace(/٫/g, ".");
}

/** Form values keep their existing API unit; only the input displays toman. */
export function parseMoneyInput(value: unknown, unit: StoredMoneyUnit = "rial"): number | string | null {
  if (value === null || value === undefined || value === "") return null;
  const normalized = normalizeMoneyDigits(String(value));
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return String(value);
  const stored = Number(normalized) * (unit === "rial" ? 10 : 1);
  return Number.isSafeInteger(stored) ? stored : String(value);
}

export function formatMoneyInput(value: unknown, unit: StoredMoneyUnit = "rial"): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "string") return value;
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: unit === "rial" ? 1 : 0 }).format(number / (unit === "rial" ? 10 : 1));
}
