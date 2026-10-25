/**
 * Weight-first shipping quotes with multi-method support.
 *
 * docs/ARCHITECTURE.md is explicit that shipping must price on
 * `f(total_grams, destination_zone, method)`, not per line item — a 20kg bag *is*
 * the cost model.
 */
import { addRial, mulRatioRial, rial, subRial, RIAL_PER_TOMAN, type Rial } from "../../globals/money";
import { GRAMS_PER_KG, type Grams } from "../../globals/weight";
import type { ShippingZone, ShippingMethodCode } from "./zones";

export interface ShippingQuote {
  feeRial: Rial;
  isFree: boolean;
  isFreight?: boolean | undefined;
  /** How much more the customer would need to spend to earn free shipping, or null if already free/inapplicable. */
  remainingToFreeRial: Rial | null;
}

export interface QuoteShippingInput {
  totalWeightG: Grams;
  zone: ShippingZone;
  method?: ShippingMethodCode | undefined;
  subtotalRial: Rial;
  /** 0 disables the free-shipping threshold entirely. */
  freeShippingThresholdRial: Rial;
}

export function quoteShipping(input: QuoteShippingInput): ShippingQuote {
  const { totalWeightG, zone, method = "post", subtotalRial, freeShippingThresholdRial } = input;

  // In-person pickup is always free
  if (method === "in_person") {
    return { feeRial: rial(0), isFree: true, remainingToFreeRial: null };
  }

  // Intercity Freight / Bus (Barbaari) is paid at the destination terminal (پس‌کرایه)
  if (method === "freight") {
    return { feeRial: rial(0), isFree: true, isFreight: true, remainingToFreeRial: null };
  }

  // Calculate base weight-based fee
  let baseFee = zone.baseFeeRial;
  let perKg = zone.perKgRial;

  if (method === "tipax") {
    baseFee = addRial(baseFee, rial(80_000));
    perKg = addRial(perKg, rial(4_000));
  } else if (method === "courier") {
    baseFee = addRial(baseFee, rial(50_000));
  }

  const raw = addRial(
    baseFee,
    mulRatioRial(perKg, totalWeightG, GRAMS_PER_KG, "ceil"),
  );

  // In Iranian commerce, all customer fees must resolve to whole Tomans (multiples of 10 Rials)
  const normalizedRaw = rial(Math.ceil(raw / RIAL_PER_TOMAN) * RIAL_PER_TOMAN);

  const qualifiesForFree = freeShippingThresholdRial > 0 && subtotalRial >= freeShippingThresholdRial;
  const feeRial = qualifiesForFree ? rial(0) : normalizedRaw;

  const remainingToFreeRial =
    freeShippingThresholdRial > 0 && !qualifiesForFree
      ? subRial(freeShippingThresholdRial, subtotalRial)
      : null;

  return { feeRial, isFree: qualifiesForFree, remainingToFreeRial };
}

export interface FreeShippingProgress {
  isFree: boolean;
  remainingRial: Rial;
  /** 0–100, for a progress bar. Always 100 once free, regardless of threshold. */
  pct: number;
}

/**
 * How close the cart is to free shipping — independent of destination zone,
 * since the threshold and subtotal are all this needs.
 */
export function freeShippingProgress(subtotalRial: Rial, thresholdRial: Rial): FreeShippingProgress {
  if (thresholdRial <= 0) return { isFree: false, remainingRial: rial(0), pct: 0 };
  if (subtotalRial >= thresholdRial) return { isFree: true, remainingRial: rial(0), pct: 100 };
  return {
    isFree: false,
    remainingRial: subRial(thresholdRial, subtotalRial),
    pct: Math.floor((subtotalRial / thresholdRial) * 100),
  };
}
