import { describe, expect, it } from "vitest";
import { allocateCartForCheckout } from "./allocation";

const lot = (id: string, harvestYear: number, quantityOnHandG = 10_000) => ({ id, varietyId: "rice", harvestYear, quantityOnHandG, quantityReservedG: 0, status: "active" });
const lots = [lot("old", 1405), lot("new", 1406)];
const skus = [{ id: "old-1kg", lotId: "old", packSizeG: 1000, priceRial: 1_000_000 }, { id: "new-1kg", lotId: "new", packSizeG: 1000, priceRial: 2_000_000 }];
const item = { id: "cart-item", varietyId: "rice", packSizeG: 1000, quantity: 1 };

describe("checkout quote allocation", () => {
  it("quotes the selected center's available lot at its own SKU price", () => {
    expect(allocateCartForCheckout([item], lots, skus).subtotalRial).toBe(1_000_000);
    const pickup = allocateCartForCheckout([item], lots, skus, { onHandByLot: new Map([["new", 1000]]), heldByLot: new Map() });
    expect(pickup.subtotalRial).toBe(2_000_000);
    expect(pickup.orderLineRows).toEqual([{ varietyId: "rice", lotId: "new", skuId: "new-1kg", packSizeG: 1000,
      packs: 1, unitPriceRial: 2_000_000, lineTotalRial: 2_000_000, lineWeightG: 1000 }]);
  });

  it("adds actual prices for packs split between differently priced lots", () => {
    const quoted = allocateCartForCheckout([{ ...item, quantity: 2 }], [lot("old", 1405, 1000), lot("new", 1406)], skus);
    expect(quoted.subtotalRial).toBe(3_000_000);
    expect(quoted.totalWeightG).toBe(2000);
    expect(quoted.reservationRows).toEqual([{ lotId: "old", quantityG: 1000 }, { lotId: "new", quantityG: 1000 }]);
  });

  it("does not promise center grams held for another unpaid order", () => {
    expect(() => allocateCartForCheckout([item], lots, skus, { onHandByLot: new Map([["new", 1000]]), heldByLot: new Map([["new", 1000]]) }))
      .toThrowError(expect.objectContaining({ code: "OUT_OF_STOCK" }));
  });

  it("accounts for shared lot grams across different pack sizes regardless of item query order", () => {
    const items = [{ ...item, id: "b", packSizeG: 5000 }, { ...item, id: "a" }];
    const prices = [...skus, { id: "old-5kg", lotId: "old", packSizeG: 5000, priceRial: 5_000_000 }, { id: "new-5kg", lotId: "new", packSizeG: 5000, priceRial: 10_000_000 }];
    const rows = [lot("old", 1405, 5000), lot("new", 1406, 5000)];
    const forward = allocateCartForCheckout(items, rows, prices);
    expect(allocateCartForCheckout([...items].reverse(), rows, prices)).toEqual(forward);
    expect(forward.subtotalRial).toBe(11_000_000);
  });
});
