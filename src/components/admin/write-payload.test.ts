import { describe, expect, it } from "vitest";
import { adminUpdatePayload } from "./write-payload";
import { updateLotSchema, updateSkuSchema, updateOrderSchema, updatePaymentSchema, updateReturnSchema, updateCouponSchema, updatePickupLocationSchema, validateFilterEnums } from "../../modules/admin/console-validation";

const uuid = "964538b3-0fa9-48ad-b2eb-676ec244c025";

describe("admin record-to-edit boundary", () => {
  it("preserves all merchant bank account fields without database metadata", () => {
    expect(adminUpdatePayload("bank_accounts", {
      id: uuid, bankName: "بانک", accountHolder: "فروشنده", cardNumber: "6037997512345678", iban: null,
      instructions: "راهنمای واریز", isActive: false, sortOrder: 1, createdAt: "2026-10-26", updatedAt: "2026-10-26", deletedAt: null,
    })).toEqual({ bankName: "بانک", accountHolder: "فروشنده", cardNumber: "6037997512345678", iban: null, instructions: "راهنمای واریز", isActive: false, sortOrder: 1 });
  });
  it("saves enriched SKU and lot records without resubmitting joined fields", () => {
    const sku = adminUpdatePayload("skus", { id: uuid, lotId: uuid, lotCode: "LOT-1", varietyNameFa: "برنج", packSizeG: 350, priceRial: 1230000, packagingFeeRial: 40000, isActive: true, createdAt: "2026-10-01" });
    expect(updateSkuSchema.safeParse(sku).success).toBe(true);
    expect(sku).not.toHaveProperty("lotCode");
    const lot = adminUpdatePayload("lots", { id: uuid, varietyNameFa: "برنج", quantityAvailableG: 9500, quantityReservedG: 500, quantityOnHandG: 10000, pricePerKgRial: 1500000, mediaItems: [{ id: uuid, lotId: uuid, deletedAt: null, createdAt: "2026-10-01", mediaType: "image", url: "/media/image.jpg", titleFa: "مزرعه", sortOrder: 0 }] });
    expect(updateLotSchema.safeParse(lot).success).toBe(true);
    expect(lot).not.toHaveProperty("quantityReservedG");
    expect((lot.mediaItems as Record<string, unknown>[])[0]).not.toHaveProperty("lotId");
  });

  it("removes immutable order/payment/return fields and keeps editable notes and addresses", () => {
    const order = adminUpdatePayload("orders", { id: uuid, customerId: uuid, customerName: "مشتری", customerMobile: "09123456789", lines: [], status: "paid", totalRial: 1, subtotalRial: 1, paidAt: "2026-10-01", fulfilledAt: null, couponId: uuid, couponCode: "TEST", deliveryMethod: "pickup", pickupLocationId: uuid, paymentMethod: "online", shipRecipientName: "گیرنده", shipLine1: "نشانی جدید" });
    expect(order).toEqual({ shipRecipientName: "گیرنده", shipLine1: "نشانی جدید" });
    expect(updateOrderSchema.safeParse(order).success).toBe(true);
    const payment = adminUpdatePayload("payments", { orderId: uuid, status: "paid", amountRial: 1, orderNumber: "TEST", verifiedAt: null, bankAccountSnapshot: { cardNumber: "6000000000000007" }, failureReason: "یادداشت" });
    expect(payment).toEqual({ failureReason: "یادداشت" });
    expect(updatePaymentSchema.safeParse(payment).success).toBe(true);
    const returned = adminUpdatePayload("returns", { orderId: uuid, customerId: uuid, orderNumber: "TEST", status: "completed", refundRial: 1, requestedAt: "2026-10-01", reason: "دلیل", resolutionNote: "یادداشت" });
    expect(returned).toEqual({ reason: "دلیل", resolutionNote: "یادداشت" });
    expect(updateReturnSchema.safeParse(returned).success).toBe(true);
  });

  it("leaves strict API schemas rejecting direct attempts to modify transactional fields", () => {
    expect(updateLotSchema.safeParse({ quantityReservedG: 0 }).success).toBe(false);
    expect(updateOrderSchema.safeParse({ status: "paid" }).success).toBe(false);
    expect(updateOrderSchema.safeParse({ totalRial: 1 }).success).toBe(false);
    expect(updatePaymentSchema.safeParse({ status: "paid" }).success).toBe(false);
    expect(updateReturnSchema.safeParse({ status: "completed" }).success).toBe(false);
  });

  it("keeps coupon limits read-only and validates percentage updates", () => {
    const coupon = adminUpdatePayload("coupons", { id: uuid, usageCount: 5, code: "TEST", discountType: "percentage", discountValue: 15, usageLimit: 100 });
    expect(coupon).not.toHaveProperty("usageCount");
    expect(updateCouponSchema.safeParse(coupon).success).toBe(true);
    expect(updateCouponSchema.safeParse({ discountType: "percentage", discountValue: 150 }).success).toBe(false);
    expect(updateCouponSchema.safeParse({ discountType: "fixed_toman", discountValue: 50 }).success).toBe(false);
  });

  it("preserves pickup location fields and strips inventory display labels", () => {
    const data = adminUpdatePayload("pickup_locations", { addressFa: "تهران، نشانی جدید مرکز", phone: "09123456789", operatingHoursFa: "۹ تا ۱۸", estimatedReadyTimeFa: "دو ساعت", mapUrl: "https://maps.example", inventory: [{ lotId: uuid, varietyNameFa: "برنج", lotCode: "LOT-1", quantityOnHandG: 1000 }] });
    expect(updatePickupLocationSchema.safeParse(data).success).toBe(true);
    expect(data.inventory).toEqual([{ lotId: uuid, quantityOnHandG: 1000 }]);
  });

  it("allows every supported grain type in list filters", () => {
    for (const grainType of ["long", "medium", "short", "nim_daneh", "laasheh", "sar_laasheh", "makhloot"]) {
      expect(() => validateFilterEnums("varieties", { grainType })).not.toThrow();
    }
    expect(() => validateFilterEnums("varieties", { grainType: "unknown" })).toThrow();
  });
});
