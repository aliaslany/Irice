import { and, asc, eq, isNull } from "drizzle-orm";
import type { Transaction } from "../../db/client";
import { lots, packagingOptions, skus } from "../../db/schema/index";
import { DomainError } from "../../globals/errors";
import { rial } from "../../globals/money";
import { grams } from "../../globals/weight";
import { derivePrice, roundToDisplayStep } from "../pricing/price";

export interface PackagingSyncResult {
  created: number;
  /** Existing template weights, including deliberately inactive/deleted SKUs. */
  unchanged: number;
}

/**
 * Add missing template weights without changing any previously configured SKU.
 * Call inside the same transaction as the authorized admin action/audit write.
 * Locking the lot serializes synchronization with its price changes and other
 * synchronization requests; the unique key also protects concurrent inserts.
 */
export async function syncMissingLotSkus(tx: Transaction, lotId: string): Promise<PackagingSyncResult> {
  const [lot] = await tx.select().from(lots).where(eq(lots.id, lotId)).for("update");
  if (!lot || lot.deletedAt) throw new DomainError("NOT_FOUND");
  if (lot.status !== "active") throw new DomainError("LOT_UNAVAILABLE");

  const templates = await tx.select().from(packagingOptions)
    .where(and(eq(packagingOptions.isActive, true), isNull(packagingOptions.deletedAt)))
    .orderBy(asc(packagingOptions.sortOrder), asc(packagingOptions.weightG));
  const existing = await tx.select({ packSizeG: skus.packSizeG }).from(skus).where(eq(skus.lotId, lotId));
  const existingWeights = new Set(existing.map((sku) => sku.packSizeG));
  const missing = templates.filter((pack) => !existingWeights.has(pack.weightG));
  if (missing.length === 0) return { created: 0, unchanged: templates.length };

  const inserted = await tx.insert(skus).values(missing.map((pack) => {
    const { totalRial } = derivePrice({
      pricePerKgRial: rial(lot.pricePerKgRial),
      packSizeG: grams(pack.weightG),
      packagingFeeRial: rial(pack.defaultPackagingFeeRial),
    });
    return {
      lotId,
      packSizeG: pack.weightG,
      priceRial: roundToDisplayStep(totalRial),
      packagingFeeRial: pack.defaultPackagingFeeRial,
      isActive: true,
    };
  })).onConflictDoNothing({ target: [skus.lotId, skus.packSizeG] }).returning({ id: skus.id });

  return { created: inserted.length, unchanged: templates.length - inserted.length };
}
