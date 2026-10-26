import { DomainError } from "../../globals/errors";
import { addRial, rial } from "../../globals/money";
import { grams, type Grams } from "../../globals/weight";
import { allocatePacksFefo } from "../inventory/allocate";

export interface CheckoutAllocationItem { id: string; varietyId: string; packSizeG: number; quantity: number }
export interface CheckoutAllocationLot { id: string; varietyId: string; harvestYear: number; quantityOnHandG: number; quantityReservedG: number; status: string }
export interface CheckoutAllocationSku { id: string; lotId: string; packSizeG: number; priceRial: number }
export interface CheckoutAllocationLine {
  varietyId: string; lotId: string; skuId: string; packSizeG: number; packs: number;
  unitPriceRial: number; lineTotalRial: number; lineWeightG: number;
}

/** The read-only quote and locked order creation use exactly the same allocation and SKU prices. */
export function allocateCartForCheckout(
  items: readonly CheckoutAllocationItem[],
  lotRows: readonly CheckoutAllocationLot[],
  skuRows: readonly CheckoutAllocationSku[],
  center?: { onHandByLot: ReadonlyMap<string, number>; heldByLot: ReadonlyMap<string, number> },
) {
  const orderLineRows: CheckoutAllocationLine[] = [];
  const reservationRows: { lotId: string; quantityG: Grams }[] = [];
  const allocatedGByLot = new Map<string, number>();
  for (const item of [...items].sort((a, b) => a.id.localeCompare(b.id))) {
    const candidates = lotRows.filter((lot) => lot.varietyId === item.varietyId
      && skuRows.some((sku) => sku.lotId === lot.id && sku.packSizeG === item.packSizeG))
      .map((lot) => {
        const allocated = allocatedGByLot.get(lot.id) ?? 0;
        const globalAvailable = Math.max(0, lot.quantityOnHandG - lot.quantityReservedG - allocated);
        const centerAvailable = center ? Math.max(0, (center.onHandByLot.get(lot.id) ?? 0) - (center.heldByLot.get(lot.id) ?? 0) - allocated) : globalAvailable;
        return { ...lot, quantityOnHandG: grams(Math.min(globalAvailable, centerAvailable)), quantityReservedG: grams(0) };
      });
    const allocations = allocatePacksFefo(candidates, grams(item.packSizeG), item.quantity);
    for (const allocation of allocations) {
      const sku = skuRows.find((row) => row.lotId === allocation.lotId && row.packSizeG === item.packSizeG);
      if (!sku) throw new DomainError("LOT_UNAVAILABLE");
      const lineWeightG = item.packSizeG * allocation.packs;
      const lineTotalRial = rial(sku.priceRial * allocation.packs);
      allocatedGByLot.set(allocation.lotId, (allocatedGByLot.get(allocation.lotId) ?? 0) + lineWeightG);
      orderLineRows.push({ varietyId: item.varietyId, lotId: allocation.lotId, skuId: sku.id, packSizeG: item.packSizeG,
        packs: allocation.packs, unitPriceRial: sku.priceRial, lineTotalRial, lineWeightG });
      reservationRows.push({ lotId: allocation.lotId, quantityG: grams(lineWeightG) });
    }
  }
  return { orderLineRows, reservationRows,
    subtotalRial: addRial(...orderLineRows.map((row) => rial(row.lineTotalRial)), rial(0)),
    totalWeightG: grams(orderLineRows.reduce((sum, row) => sum + row.lineWeightG, 0)),
  };
}
