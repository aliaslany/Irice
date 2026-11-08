/**
 * Convert integer amounts (e.g. Toman) into Persian words.
 * Example: 655000 -> ششصد و پنجاه و پنج هزار
 */

const ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"];
const TEENS = [
  "ده",
  "یازده",
  "دوازده",
  "سیزده",
  "چهارده",
  "پانزده",
  "شانزده",
  "هفده",
  "هجده",
  "نوزده",
];
const TENS = ["", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"];
const HUNDREDS = [
  "",
  "صد",
  "دویست",
  "سیصد",
  "چهارصد",
  "پانصد",
  "ششصد",
  "هفتصد",
  "هشتصد",
  "نهصد",
];
const SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"];

function threeDigitsToWords(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const remainder = n % 100;

  if (h > 0) parts.push(HUNDREDS[h]!);

  if (remainder >= 10 && remainder < 20) {
    parts.push(TEENS[remainder - 10]!);
  } else {
    const t = Math.floor(remainder / 10);
    const o = remainder % 10;
    if (t > 0) parts.push(TENS[t]!);
    if (o > 0) parts.push(ONES[o]!);
  }

  return parts.join(" و ");
}

export function numberToPersianWords(num: number): string {
  if (num === 0) return "صفر";
  if (!Number.isFinite(num)) return "";

  const isNegative = num < 0;
  let absNum = Math.abs(Math.round(num));

  const scaleParts: string[] = [];
  let scaleIndex = 0;

  while (absNum > 0) {
    const chunk = absNum % 1000;
    if (chunk > 0) {
      const words = threeDigitsToWords(chunk);
      const scale = SCALES[scaleIndex];
      scaleParts.unshift(scale ? `${words} ${scale}` : words);
    }
    absNum = Math.floor(absNum / 1000);
    scaleIndex++;
  }

  const result = scaleParts.join(" و ");
  return isNegative ? `منفی ${result}` : result;
}
