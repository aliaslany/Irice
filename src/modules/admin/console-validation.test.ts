import { describe, expect, it } from "vitest";
import { consoleBody, listOptions, createVarietySchema, updateVarietySchema, updateReviewSchema, createLotSchema, updateLotSchema } from "./console-validation";

describe("admin input validation", () => {
  it("permits safe content fields and rejects mass assignment into prices or IDs", () => {
    const value = { slug: "hashemi", nameFa: "هاشمی", grainType: "long" };
    expect(createVarietySchema.safeParse(value).success).toBe(true);
    expect(createVarietySchema.safeParse({ ...value, pricePerKgRial: 1 }).success).toBe(false);
    expect(updateVarietySchema.safeParse({ id: "changed", isPublished: true }).success).toBe(false);
    expect(updateReviewSchema.safeParse({ rating: 5, isPublished: true }).success).toBe(false);
    expect(updateReviewSchema.safeParse({ isPublished: false }).success).toBe(true);
  });

  it("rejects executable/protocol-relative image URLs and allows HTTPS/site paths", () => {
    for (const heroImageUrl of ["javascript:alert(1)", "//evil.example/x.png", "/\\evil.example/x", "http://evil.example/x"]) {
      expect(updateVarietySchema.safeParse({ heroImageUrl }).success).toBe(false);
    }
    for (const heroImageUrl of ["/uploads/rice.jpg", "https://images.example/rice.jpg", null]) {
      expect(updateVarietySchema.safeParse({ heroImageUrl }).success).toBe(true);
    }
  });

  it("limits get-many UUID lists to one bounded batch", () => {
    const url = new URL("https://azdast.ir/api/admin/orders");
    url.searchParams.set("filter", JSON.stringify({ ids: Array(101).fill("964538b3-0fa9-48ad-b2eb-676ec244c025") }));
    expect(() => listOptions(url, "orders")).toThrow();
  });

  it("rejects oversized chunked JSON before parsing it", async () => {
    const request = new Request("https://azdast.ir/api/admin/varieties", { method: "POST", headers: { Origin: "https://azdast.ir", "Content-Type": "application/json" }, body: JSON.stringify({ descriptionFa: "x".repeat(70_000) }) });
    await expect(consoleBody(request, "https://azdast.ir")).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("validates lot creation and inventory amounts", () => {
    const validLot = {
      varietyId: "964538b3-0fa9-48ad-b2eb-676ec244c025",
      code: "HSH-1405-01",
      originProvince: "مازندران",
      originCity: "فریدونکنار",
      harvestYear: 1405,
      cropCycle: "first",
      grade: "momtaz",
      pricePerKgRial: 2000000,
      quantityOnHandG: 500000,
      status: "active",
    };
    expect(createLotSchema.safeParse(validLot).success).toBe(true);
    expect(createLotSchema.safeParse({ ...validLot, quantityOnHandG: -5 }).success).toBe(false);
    expect(updateLotSchema.safeParse({ quantityOnHandG: 1000000 }).success).toBe(true);
  });

  it("accepts isDeleted filter in listOptions", () => {
    const url = new URL("https://azdast.ir/api/admin/lots");
    url.searchParams.set("filter", JSON.stringify({ isDeleted: "true" }));
    const opts = listOptions(url, "lots");
    expect(opts.filter.isDeleted).toBe("true");

    url.searchParams.set("filter", JSON.stringify({ isDeleted: "invalid" }));
    expect(() => listOptions(url, "lots")).toThrow();
  });
});
