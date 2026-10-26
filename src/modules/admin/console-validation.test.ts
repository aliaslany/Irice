import { describe, expect, it } from "vitest";
import {
  consoleBody, listOptions, createVarietySchema, updateVarietySchema, updateReviewSchema,
  createLotSchema, updateLotSchema, createGuideSchema, updateGuideSchema, createPaymentSchema, createOrderSchema,
  createShippingMethodSchema, updateShippingMethodSchema, createShippingZoneSchema, updateShippingZoneSchema,
  validateFilterEnums, uniqueViolationToValidationError,
} from "./console-validation";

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
    for (const heroImageUrl of ["/uploads/rice.jpg", "https://images.example/rice.jpg", "", null]) {
      const parsed = updateVarietySchema.safeParse({ heroImageUrl });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.heroImageUrl).toBe(heroImageUrl === "" ? null : heroImageUrl);
      }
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

  it("validates guide articles creation and updates", () => {
    const validGuide = {
      slug: "choosing-rice-guide",
      title: "راهنمای جامع انتخاب برنج",
      summary: "چگونه بهترین برنج طارم یا هاشمی را برای خانواده خود انتخاب کنیم.",
      category: "شناخت برنج",
      content: "پاراگراف اول راهنما.\n\nپاراگراف دوم راهنما.",
      sortOrder: 1,
      isPublished: true,
    };
    expect(createGuideSchema.safeParse(validGuide).success).toBe(true);

    // Slug validation: must not contain invalid chars like spaces or uppercase
    expect(createGuideSchema.safeParse({ ...validGuide, slug: "Invalid Slug" }).success).toBe(false);
    expect(createGuideSchema.safeParse({ ...validGuide, title: "ab" }).success).toBe(false); // min 3 chars
    expect(createGuideSchema.safeParse({ ...validGuide, summary: "short" }).success).toBe(false); // min 10 chars

    // Update allows partial fields
    expect(updateGuideSchema.safeParse({ title: "عنوان ویرایش شده جدید" }).success).toBe(true);
    expect(updateGuideSchema.safeParse({ isPublished: false }).success).toBe(true);
    expect(updateGuideSchema.safeParse({ restore: true }).success).toBe(true);
    expect(updateGuideSchema.safeParse({}).success).toBe(false); // empty refine
  });

  it("creates only manually evidenced bank payments while allowing DigiPay list filters", () => {
    const validDigipayPayment = {
      orderId: "123e4567-e89b-12d3-a456-426614174000",
      provider: "digipay",
      amountRial: 2500000,
    };
    expect(createPaymentSchema.safeParse(validDigipayPayment).success).toBe(false);
    expect(createPaymentSchema.safeParse({ ...validDigipayPayment, provider: "card_to_card", refId: "test-bank-receipt" }).success).toBe(true);
    expect(createPaymentSchema.safeParse({ ...validDigipayPayment, provider: "card_to_card" }).success).toBe(false);
    expect(() => validateFilterEnums("payments", { provider: "digipay" })).not.toThrow();
  });

  it("requires manual order packs and delivery while leaving financial snapshots to the server", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    const input = { customerId: id, shipRecipientName: "گیرنده", shipRecipientMobile: "09120000000",
      shipProvince: "گیلان", shipCity: "رشت", shipLine1: "نشانی", shippingMethod: "post",
      items: [{ skuId: id, packs: 2 }] };
    expect(createOrderSchema.safeParse(input).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...input, items: [] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, totalRial: 1 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, shippingMethod: "" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, items: [{ skuId: id, packs: 0 }] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, items: [input.items[0], input.items[0]] }).success).toBe(false);
  });

  it("validates shipping methods creation and update schema", () => {
    const validMethod = {
      code: "special_courier",
      titleFa: "ارسال اختصاصی",
      subtitleFa: "تحویل درب منزل با هماهنگی",
      badgeFa: "سفارشی",
      estimatedDays: "همان روز",
      extraBaseFeeRial: 60000,
      extraPerKgRial: 2000,
      freeShippingThresholdRial: 20000000,
      isFreight: false,
      isActive: true,
      sortOrder: 1,
    };
    expect(createShippingMethodSchema.safeParse(validMethod).success).toBe(true);

    // Negative amounts rejected
    expect(createShippingMethodSchema.safeParse({ ...validMethod, extraBaseFeeRial: -100 }).success).toBe(false);

    // Partial updates
    expect(updateShippingMethodSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateShippingMethodSchema.safeParse({ extraBaseFeeRial: 120000 }).success).toBe(true);
    expect(updateShippingMethodSchema.safeParse({}).success).toBe(false); // empty rejected
  });

  it("validates shipping zones creation and update schema", () => {
    const validZone = {
      code: "south_zone",
      labelFa: "جنوب کشور",
      provincesFa: "فارس، هرمزگان، بوشهر، خوزستان",
      baseFeeRial: 380000,
      perKgRial: 17000,
      isActive: true,
      sortOrder: 4,
    };
    expect(createShippingZoneSchema.safeParse(validZone).success).toBe(true);

    // Negative rates rejected
    expect(createShippingZoneSchema.safeParse({ ...validZone, perKgRial: -500 }).success).toBe(false);

    // Updates
    expect(updateShippingZoneSchema.safeParse({ baseFeeRial: 400000 }).success).toBe(true);
    expect(updateShippingZoneSchema.safeParse({ provincesFa: "فارس، هرمزگان" }).success).toBe(true);
    expect(updateShippingZoneSchema.safeParse({}).success).toBe(false);
  });

  it("converts postgres unique violation errors to readable form field errors", () => {
    const skuErr = {
      code: "23505",
      constraint_name: "skus_lot_pack_unique",
      detail: "Key (lot_id, pack_size_g)=(11111111-1111-1111-1111-111111111111, 20000) already exists.",
    };
    const skuValidation = uniqueViolationToValidationError("skus", skuErr);
    expect(skuValidation).not.toBeNull();
    expect(skuValidation?.issues[0]?.path).toEqual(["packSizeG"]);
    expect(skuValidation?.issues[0]?.message).toContain("این وزن بسته قبلاً برای این محموله تعریف شده است");

    const packErr = {
      code: "23505",
      constraint_name: "packaging_options_weight_g_unique",
      detail: "Key (weight_g)=(20000) already exists.",
    };
    const packValidation = uniqueViolationToValidationError("packaging_options", packErr);
    expect(packValidation).not.toBeNull();
    expect(packValidation?.issues[0]?.path).toEqual(["weightG"]);
    expect(packValidation?.issues[0]?.message).toContain("این وزن بسته‌بندی قبلاً تعریف شده است");
  });
});

