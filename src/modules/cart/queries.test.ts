import { beforeEach, describe, expect, it, vi } from "vitest";
import { grams } from "../../globals/weight";
import { lots, skus, varieties } from "../../db/schema/index";
import { allocateCartForCheckout } from "../checkout/allocation";

const select = vi.hoisted(() => vi.fn());
vi.mock("../../db/client", () => ({ db: { select } }));
import { resolveCartLines, type RawCartItem } from "./queries";

const variety = { id: "rice", slug: "rice", nameFa: "برنج تست", isPublished: true, deletedAt: null };
const lot = (id: string, year: number, quantityOnHandG: number, quantityReservedG = 0) => ({
  id, varietyId: variety.id, harvestYear: year, code: id, quantityOnHandG, quantityReservedG, status: "active",
});
const sku = (lotId: string, packSizeG: number, priceRial: number) => ({ id: `${lotId}-${packSizeG}`, lotId, packSizeG, priceRial });
const item = (id: string, packSizeG: number, quantity = 1): RawCartItem => ({ id, varietyId: variety.id, packSizeG: grams(packSizeG), quantity });

function reads(lotRows: ReturnType<typeof lot>[], skuRows: ReturnType<typeof sku>[], published = true) {
  select.mockImplementation(() => ({ from: (table: unknown) => ({ where: async () => {
    if (table === varieties) return published ? [variety] : [];
    if (table === lots) return lotRows;
    if (table === skus) return skuRows;
    throw new Error("Unexpected cart read");
  } }) }));
}

beforeEach(() => vi.clearAllMocks());

describe("cart uses checkout's exact FEFO quote", () => {
  it("sums the actual pack prices when a line crosses differently priced lots", async () => {
    const lotRows = [lot("old", 1404, 1000), lot("new", 1405, 10_000)];
    const skuRows = [sku("old", 1000, 1_000_000), sku("new", 1000, 2_000_000)];
    reads(lotRows, skuRows);
    const items = [item("a", 1000, 3)];
    const [resolved] = await resolveCartLines(items);
    expect(resolved).toMatchObject({ isAvailable: true, unitPriceRial: 1_000_000, lineTotalRial: 5_000_000, lineWeightG: 3000 });
    expect(resolved!.lineTotalRial).toBe(allocateCartForCheckout(items, lotRows, skuRows).subtotalRial);
  });

  it("shares grams between weights and uses the next lot's SKU price when necessary", async () => {
    const lotRows = [lot("old", 1404, 5000), lot("new", 1405, 5000)];
    const skuRows = [sku("old", 1000, 1_000_000), sku("new", 1000, 2_000_000), sku("old", 5000, 5_000_000), sku("new", 5000, 10_000_000)];
    reads(lotRows, skuRows);
    const items = [item("b", 5000), item("a", 1000)];
    const resolved = await resolveCartLines(items);
    expect(resolved.map((line) => [line.itemId, line.lineTotalRial, line.isAvailable])).toEqual([["b", 10_000_000, true], ["a", 1_000_000, true]]);
    expect(resolved.reduce((sum, line) => sum + line.lineTotalRial, 0)).toBe(allocateCartForCheckout(items, lotRows, skuRows).subtotalRial);
    expect(await resolveCartLines([...items].reverse())).toEqual([...resolved].reverse());
  });

  it("marks a competing weight unavailable when both lines cannot share the remaining grams", async () => {
    reads([lot("old", 1404, 5000)], [sku("old", 1000, 1_000_000), sku("old", 5000, 5_000_000)]);
    const resolved = await resolveCartLines([item("b", 5000), item("a", 1000)]);
    expect(resolved.map((line) => [line.itemId, line.isAvailable, line.lineTotalRial])).toEqual([["b", false, 0], ["a", true, 1_000_000]]);
  });

  it("does not consume a failed partial line's grams or ignore existing reservations", async () => {
    reads([lot("old", 1404, 3000, 1000)], [sku("old", 1000, 1_000_000)]);
    const resolved = await resolveCartLines([item("a", 1000, 3), item("b", 1000, 2)]);
    expect(resolved.map((line) => [line.itemId, line.isAvailable, line.lineTotalRial])).toEqual([["a", false, 0], ["b", true, 2_000_000]]);
  });

  it("never quotes a hidden product, even if its inventory exists", async () => {
    reads([lot("old", 1404, 10_000)], [sku("old", 1000, 1_000_000)], false);
    expect((await resolveCartLines([item("a", 1000)]))[0]).toMatchObject({ isAvailable: false, unitPriceRial: 0, lineTotalRial: 0 });
  });
});
