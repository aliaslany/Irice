import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "../../globals/errors";
import { fromToman, rial, toToman } from "../../globals/money";
import { kg } from "../../globals/weight";
import {
  DEFAULT_SHIPPING_METHOD_ROWS,
  DEFAULT_SHIPPING_ZONE_ROWS,
  calculateDynamicShippingQuote,
  getActiveShippingMethods,
  getActiveShippingZones,
  matchZoneForProvince,
  resolveEffectiveFreeShippingThresholdRial,
} from "./queries";
import type { ShippingMethodRow, ShippingZoneRow } from "../../db/schema/shipping";

const { shippingRows } = vi.hoisted(() => ({ shippingRows: vi.fn() }));
vi.mock("../../db/client", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ orderBy: shippingRows }) }) }),
  },
}));

describe("Active shipping database configuration", () => {
  beforeEach(() => { shippingRows.mockReset(); });

  it("preserves an intentionally empty configuration rather than reviving default methods or zones", async () => {
    shippingRows.mockResolvedValue([]);
    await expect(getActiveShippingMethods()).resolves.toEqual([]);
    await expect(getActiveShippingZones()).resolves.toEqual([]);
  });

  it("propagates database failures rather than pricing customer orders with legacy defaults", async () => {
    const failure = new Error("shipping query unavailable");
    shippingRows.mockRejectedValue(failure);
    await expect(getActiveShippingMethods()).rejects.toBe(failure);
    await expect(getActiveShippingZones()).rejects.toBe(failure);
  });
});

describe("Shipping dynamic queries & quote calculation", () => {
  const customZones: ShippingZoneRow[] = [
    {
      id: "zone-1",
      code: "caspian",
      labelFa: "حوزه کاسپین",
      provincesFa: "گیلان، مازندران، گلستان، اردبیل",
      baseFeeRial: 180_000,
      perKgRial: 9_000,
      isActive: true,
      sortOrder: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    },
    {
      id: "zone-2",
      code: "central",
      labelFa: "پایتخت و استان‌های مرکزی",
      provincesFa: "تهران، البرز، قم، اصفهان",
      baseFeeRial: 300_000,
      perKgRial: 14_000,
      isActive: true,
      sortOrder: 2,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    },
    {
      id: "zone-3",
      code: "rest_of_country",
      labelFa: "سایر نقاط",
      provincesFa: "",
      baseFeeRial: 400_000,
      perKgRial: 18_000,
      isActive: true,
      sortOrder: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    },
  ];

  it("matches province correctly with comma or whitespace separators", () => {
    expect(matchZoneForProvince("گیلان", customZones).code).toBe("caspian");
    expect(matchZoneForProvince("اردبیل", customZones).code).toBe("caspian");
    expect(matchZoneForProvince("  البرز  ", customZones).code).toBe("central");
    expect(matchZoneForProvince("اصفهان", customZones).code).toBe("central");
    expect(matchZoneForProvince("بوشهر", customZones).code).toBe("rest_of_country");
  });

  it("normalizes Arabic yeh/kaf and Persian semicolon separators", () => {
    const zones = [{ ...customZones[0]!, provincesFa: "گیلان؛ کرمان" }, customZones[2]!];
    expect(matchZoneForProvince("گيلان", zones).code).toBe("caspian");
    expect(matchZoneForProvince("كرمان", zones).code).toBe("caspian");
  });

  it("rejects uncovered destinations instead of charging the first zone's price", () => {
    expect(() => matchZoneForProvince("هرمزگان", [customZones[0]!])).toThrow(DomainError);
    expect(() => matchZoneForProvince("هرمزگان", [])).toThrow(DomainError);
    expect(() => matchZoneForProvince("", customZones)).toThrow(DomainError);
  });

  it("ignores inactive or deleted catchalls and gives explicit province coverage precedence", () => {
    expect(matchZoneForProvince("گیلان", [customZones[2]!, customZones[0]!]).code).toBe("caspian");
    expect(() => matchZoneForProvince("هرمزگان", [{ ...customZones[2]!, isActive: false }])).toThrow(DomainError);
    expect(() => matchZoneForProvince("هرمزگان", [{ ...customZones[2]!, deletedAt: new Date() }])).toThrow(DomainError);
  });

  it.each(["tipax", "courier"])("honors explicit zero surcharges for %s", (code) => {
    const method: ShippingMethodRow = {
      ...DEFAULT_SHIPPING_METHOD_ROWS.find((method) => method.code === code)!,
      id: "method-zero-fees", createdAt: new Date(), updatedAt: new Date(), deletedAt: null,
      extraBaseFeeRial: 0, extraPerKgRial: 0,
    };
    const quote = calculateDynamicShippingQuote({ totalWeightG: kg(1), zone: customZones[1]!, method, subtotalRial: fromToman(100_000) });
    expect(quote.feeRial).toBe(314_000);
  });

  it("calculates quotes using dynamic zone base fee and per-kg rates", () => {
    const zone = customZones[0]!; // 180,000 base + 9,000 per kg
    const quote = calculateDynamicShippingQuote({
      totalWeightG: kg(10),
      zone,
      method: "post",
      subtotalRial: fromToman(1_000_000),
    });
    // 180,000 + (10 * 9,000) = 270,000 Rial = 27,000 Toman
    expect(toToman(quote.feeRial)).toBe(27_000);
    expect(quote.isFree).toBe(false);
  });

  it("applies method-level extra fees configured by administrator", () => {
    const zone = customZones[1]!; // 300,000 base + 14,000 per kg
    const customExpressMethod: ShippingMethodRow = {
      id: "method-express",
      code: "vip_express",
      titleFa: "ارسال VIP ویژه",
      subtitleFa: "تحویل فوق‌سریع",
      badgeFa: "VIP",
      estimatedDays: "۲۴ ساعت",
      extraBaseFeeRial: 100_000, // + 10,000 Toman
      extraPerKgRial: 5_000, // + 500 Toman per kg
      freeShippingThresholdRial: null,
      isFreight: false,
      isActive: true,
      sortOrder: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const quote = calculateDynamicShippingQuote({
      totalWeightG: kg(5),
      zone,
      method: customExpressMethod,
      subtotalRial: fromToman(500_000),
    });

    // Base: 300,000 + 100,000 = 400,000
    // Per kg: 14,000 + 5,000 = 19,000 * 5 = 95,000
    // Total: 495,000 Rial = 49,500 Toman
    expect(toToman(quote.feeRial)).toBe(49_500);
    expect(quote.isFree).toBe(false);
  });

  it("applies method-specific free shipping threshold when set", () => {
    const zone = customZones[0]!;
    const methodWithThreshold: ShippingMethodRow = {
      id: "method-post",
      code: "post",
      titleFa: "پست پیشتاز",
      subtitleFa: "سراسری",
      badgeFa: "پست",
      estimatedDays: "۳ روز",
      extraBaseFeeRial: 0,
      extraPerKgRial: 0,
      freeShippingThresholdRial: fromToman(1_500_000), // 1.5 million Toman
      isFreight: false,
      isActive: true,
      sortOrder: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    // Subtotal under threshold
    const under = calculateDynamicShippingQuote({
      totalWeightG: kg(10),
      zone,
      method: methodWithThreshold,
      subtotalRial: fromToman(1_000_000),
    });
    expect(under.isFree).toBe(false);
    expect(toToman(under.remainingToFreeRial!)).toBe(500_000);

    // Subtotal meets threshold
    const over = calculateDynamicShippingQuote({
      totalWeightG: kg(10),
      zone,
      method: methodWithThreshold,
      subtotalRial: fromToman(1_500_000),
    });
    expect(over.isFree).toBe(true);
    expect(over.feeRial).toBe(0);
    expect(over.remainingToFreeRial).toBeNull();
  });

  it("treats freight as free in checkout with isFreight flag (پس‌کرایه)", () => {
    const quote = calculateDynamicShippingQuote({
      totalWeightG: kg(80),
      zone: customZones[2]!,
      method: {
        code: "freight",
        titleFa: "باربری بین‌شهری",
        subtitleFa: "پس‌کرایه",
        badgeFa: "عمده",
        estimatedDays: "۲ روز",
        isFreight: true,
      },
      subtotalRial: fromToman(8_000_000),
    });
    expect(quote.isFree).toBe(true);
    expect(quote.isFreight).toBe(true);
    expect(quote.feeRial).toBe(0);
  });

  it("treats in_person collection as completely free (۰ ریال)", () => {
    const quote = calculateDynamicShippingQuote({
      totalWeightG: kg(20),
      zone: customZones[0]!,
      method: "in_person",
      subtotalRial: fromToman(2_000_000),
    });
    expect(quote.isFree).toBe(true);
    expect(quote.feeRial).toBe(0);
  });

  it("contains sensible default fallback rows", () => {
    expect(DEFAULT_SHIPPING_METHOD_ROWS.length).toBe(5);
    expect(DEFAULT_SHIPPING_METHOD_ROWS.map((m) => m.code)).toEqual([
      "post",
      "tipax",
      "courier",
      "freight",
      "in_person",
    ]);
    expect(DEFAULT_SHIPPING_ZONE_ROWS.length).toBe(3);
    expect(DEFAULT_SHIPPING_ZONE_ROWS.map((z) => z.code)).toEqual([
      "north",
      "tehran",
      "rest_of_country",
    ]);
  });

  it("resolves lowest positive free-shipping threshold from active standard shipping methods", () => {
    const res = resolveEffectiveFreeShippingThresholdRial(
      [
        { code: "in_person", isActive: true, isFreight: false, freeShippingThresholdRial: 100_000 },
        { code: "freight", isActive: true, isFreight: true, freeShippingThresholdRial: 200_000 },
        { code: "post", isActive: true, isFreight: false, freeShippingThresholdRial: 20_000_000 },
        { code: "tipax", isActive: true, isFreight: false, freeShippingThresholdRial: 35_000_000 },
      ],
      fromToman(5_000_000),
    );
    expect(res).toBe(20_000_000);

    const fallback = resolveEffectiveFreeShippingThresholdRial(
      [{ code: "post", isActive: true, isFreight: false, freeShippingThresholdRial: null }],
      fromToman(1_500_000),
    );
    expect(toToman(fallback)).toBe(1_500_000);
  });
});
