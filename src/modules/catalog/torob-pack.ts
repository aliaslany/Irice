import { formatWeight, grams } from "../../globals/weight";

export function withRicePrefix(nameFa: string): string {
  const trimmed = nameFa.trim();
  if (!trimmed) return "برنج";
  return trimmed.includes("برنج") ? trimmed : `برنج ${trimmed}`;
}

export function formatTorobPackLabel(packSizeG: number): string {
  const weightFa = formatWeight(grams(packSizeG));
  return packSizeG < 1000 ? `پک تست ${weightFa}` : `کیسه ${weightFa}`;
}

export function formatTorobProductTitle(varietyNameFa: string, packSizeG: number): string {
  return `${withRicePrefix(varietyNameFa)} (${formatTorobPackLabel(packSizeG)})`;
}

export function torobPackUniqueId(varietyId: string, packSizeG: number): string {
  return `${varietyId}-${packSizeG}`;
}

export function parsePackSizeParam(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
