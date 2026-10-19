import { describe, expect, it } from "vitest";
import {
  createCouponSchema,
  createHomeGallerySchema,
  createPackagingOptionSchema,
  createPickupLocationSchema,
  createProductBadgeSchema,
  createLotSchema,
  createVarietySchema,
  formatZodErrorsForReactAdmin,
  validated,
  ValidationErrorWithIssues,
} from "./console-validation";
import { assertAdminPermission, type AdminIdentity } from "./access";
import { SUPPORT_PHONE_PRIMARY, SUPPORT_PHONE_SECONDARY } from "../../globals/config";
import { SITE_METADATA } from "../../globals/site";
import { SUPPORT_CONTACTS, BRAND_NAME_FA } from "../support/contacts";
import { CROP_CYCLE_LABELS_FA, GRAIN_TYPE_LABELS_FA } from "../../db/schema/enums";

describe("Az Dast 13 Features Suite", () => {
  describe("Feature 8: Support Phone Numbers", () => {
    it("has primary 09917540350 and secondary 09922434338", () => {
      expect(SUPPORT_PHONE_PRIMARY).toBe("09917540350");
      expect(SUPPORT_PHONE_SECONDARY).toBe("09922434338");
      expect(SITE_METADATA.supportPhonePrimary).toBe("09917540350");
      expect(SITE_METADATA.supportPhoneSecondary).toBe("09922434338");
      expect(SUPPORT_CONTACTS.phonePrimary).toBe("09917540350");
      expect(SUPPORT_CONTACTS.phoneSecondary).toBe("09922434338");
      expect(SUPPORT_CONTACTS.phonePrimaryFa).toBe("۰۹۹۱۷۵۴۰۳۵۰");
      expect(SUPPORT_CONTACTS.phonePrimaryTel).toBe("tel:09917540350");
    });
  });

  describe("Feature 10: Official Basalam & Instagram Hyperlinks", () => {
    it("contains official verified store links", () => {
      expect(SUPPORT_CONTACTS.social.basalamUrl).toBe("https://basalam.com/azdast");
      expect(SUPPORT_CONTACTS.social.instagramUrl).toBe(
        "https://instagram.com/p/DegvvG2CI7o?exln=MTB4OHB0NXV5eDRjcw=="
      );
    });
  });

  describe("Feature 13: Brand Name Rebranding", () => {
    it("ensures brand name is 'از دست'", () => {
      expect(BRAND_NAME_FA).toBe("از دست");
      expect(SITE_METADATA.nameFa).toBe("از دست");
    });
  });

  describe("Feature 4: Cultivation Cycle Expansion", () => {
    it("supports single and days_120 crop cycles in validation and labels", () => {
      expect(CROP_CYCLE_LABELS_FA.single).toBe("تک‌کشت");
      expect(CROP_CYCLE_LABELS_FA.days_120).toBe("کشت ۱۲۰ روزه");

      const baseLot = {
        varietyId: "964538b3-0fa9-48ad-b2eb-676ec244c025",
        code: "HSH-1405-CYCLE",
        originProvince: "مازندران",
        originCity: "فریدونکنار",
        harvestYear: 1405,
        grade: "momtaz",
        pricePerKgRial: 2000000,
        quantityOnHandG: 500000,
        status: "active",
      };

      expect(createLotSchema.safeParse({ ...baseLot, cropCycle: "single" }).success).toBe(true);
      expect(createLotSchema.safeParse({ ...baseLot, cropCycle: "days_120" }).success).toBe(true);
    });
  });

  describe("Feature 9: Grain Type Expansion", () => {
    it("supports nim_daneh, laasheh, sar_laasheh, makhloot in varieties", () => {
      expect(GRAIN_TYPE_LABELS_FA.nim_daneh).toBe("نیم‌دانه");
      expect(GRAIN_TYPE_LABELS_FA.laasheh).toBe("لاشه");
      expect(GRAIN_TYPE_LABELS_FA.sar_laasheh).toBe("سرلاشه");
      expect(GRAIN_TYPE_LABELS_FA.makhloot).toBe("مخلوط (برای الک کارخانه‌ای و سورت‌نشده)");

      for (const grainType of ["nim_daneh", "laasheh", "sar_laasheh", "makhloot"] as const) {
        const parsed = createVarietySchema.safeParse({
          slug: `rice-${grainType.replace(/_/g, "-")}`,
          nameFa: `برنج ${grainType}`,
          grainType,
        });
        expect(parsed.success).toBe(true);
      }
    });
  });

  describe("Feature 1: Lot Media Upload Validation", () => {
    it("validates multiple images and videos attached to a lot", () => {
      const lotWithMedia = {
        varietyId: "964538b3-0fa9-48ad-b2eb-676ec244c025",
        code: "HSH-1405-MEDIA",
        originProvince: "مازندران",
        originCity: "فریدونکنار",
        harvestYear: 1405,
        cropCycle: "first",
        grade: "momtaz",
        pricePerKgRial: 2000000,
        quantityOnHandG: 500000,
        status: "active",
        mediaItems: [
          {
            mediaType: "image" as const,
            url: "https://cdn.example.com/field.jpg",
            thumbnailUrl: "https://cdn.example.com/field-thumb.jpg",
            titleFa: "تصویر شالیزار فریدونکنار",
            sortOrder: 1,
          },
          {
            mediaType: "video" as const,
            url: "https://cdn.example.com/milling.mp4",
            titleFa: "فیلم دستگاه الک و سورتینگ",
            sortOrder: 2,
          },
        ],
      };

      const result = createLotSchema.safeParse(lotWithMedia);
      expect(result.success).toBe(true);
      expect(result.data?.mediaItems?.length).toBe(2);
    });
  });

  describe("Feature 3: Home Gallery Section", () => {
    it("validates home gallery video and image items", () => {
      const validItem = {
        titleFa: "برداشت سنتی برنج در مرداد ماه",
        mediaType: "video" as const,
        mediaUrl: "https://cdn.example.com/harvest.mp4",
        thumbnailUrl: "https://cdn.example.com/harvest-cover.jpg",
        descriptionFa: "گزارش ویدیویی از بریدن ساقه‌های طلایی طارم",
        sortOrder: 1,
        isPublished: true,
      };

      expect(createHomeGallerySchema.safeParse(validItem).success).toBe(true);
      expect(createHomeGallerySchema.safeParse({ ...validItem, titleFa: "" }).success).toBe(false);
      expect(createHomeGallerySchema.safeParse({ ...validItem, mediaUrl: "" }).success).toBe(false);
    });
  });

  describe("Feature 5: Dynamic Packaging Options", () => {
    it("validates bag packaging types and sizes", () => {
      const pack = {
        nameFa: "کیسه متقال ۱۰ کیلویی سنتی",
        weightG: 10000,
        bagMaterialFa: "کیسه متقال سنتی بدون تعریق",
        defaultPackagingFeeRial: 650000,
        sortOrder: 3,
        isActive: true,
      };

      expect(createPackagingOptionSchema.safeParse(pack).success).toBe(true);
      expect(createPackagingOptionSchema.safeParse({ ...pack, weightG: -10 }).success).toBe(false);
    });
  });

  describe("Feature 7: Margin Badges & Trust Guarantees", () => {
    it("validates margin trust badges", () => {
      const badge = {
        titleFa: "ضمانت ۱۰ روزه پخت",
        subtitleFa: "امکان مرجوعی بی‌قیدوشرط کیسه در صورت عدم رضایت",
        iconEmoji: "🛡️",
        sortOrder: 1,
        isActive: true,
      };

      expect(createProductBadgeSchema.safeParse(badge).success).toBe(true);
      expect(createProductBadgeSchema.safeParse({ ...badge, titleFa: "" }).success).toBe(false);
    });
  });

  describe("Feature 11: Coupon Discounts & 1-Click Generation", () => {
    it("validates percentage coupons and fixed Toman coupons", () => {
      const pctCoupon = {
        code: "AZDAST-NOWRUZ",
        discountType: "percentage" as const,
        discountValue: 15,
        maxDiscountToman: 200000,
        minOrderToman: 500000,
        usageLimit: 100,
        isActive: true,
      };
      expect(createCouponSchema.safeParse(pctCoupon).success).toBe(true);

      // Percentage cannot exceed 100%
      expect(createCouponSchema.safeParse({ ...pctCoupon, discountValue: 105 }).success).toBe(false);

      const fixedCoupon = {
        code: "AZDAST-50K",
        discountType: "fixed_toman" as const,
        discountValue: 50000,
        minOrderToman: 300000,
        isActive: true,
      };
      expect(createCouponSchema.safeParse(fixedCoupon).success).toBe(true);

      // Fixed Toman cannot be under 1,000 Toman
      expect(createCouponSchema.safeParse({ ...fixedCoupon, discountValue: 500 }).success).toBe(false);
    });
  });

  describe("Feature 12: In-Person Pickup Locations", () => {
    it("validates pickup warehouse points with Iranian phone regex", () => {
      const location = {
        titleFa: "انبار مرکزی فریدونکنار (تحویل مستقیم از شالیکوبی)",
        addressFa: "مازندران، فریدونکنار، جاده آمل، جنب کارخانه نمونه از دست",
        city: "فریدونکنار",
        province: "مازندران",
        phone: "09917540350",
        operatingHoursFa: "همه‌روزه از ۸ صبح تا ۶ عصر",
        mapUrl: "https://maps.google.com/?q=36.6864,52.5225",
        isActive: true,
        sortOrder: 1,
      };

      expect(createPickupLocationSchema.safeParse(location).success).toBe(true);
      // Invalid phone number
      expect(createPickupLocationSchema.safeParse({ ...location, phone: "12345" }).success).toBe(false);
    });
  });

  describe("Feature 6: Red Field Form Validation UX for React-Admin", () => {
    it("maps Zod issues into exact field errors for React-Admin", () => {
      try {
        validated(createPickupLocationSchema, {
          titleFa: "انبار",
          addressFa: "کوتاه",
          city: "",
          province: "",
          phone: "invalid",
          operatingHoursFa: "",
        });
        expect.unreachable("should have thrown ValidationErrorWithIssues");
      } catch (err) {
        expect(err).toBeInstanceOf(ValidationErrorWithIssues);
        const issues = (err as ValidationErrorWithIssues).issues;
        const formatted = formatZodErrorsForReactAdmin(issues);

        expect(formatted.errors).toHaveProperty("city");
        expect(formatted.errors).toHaveProperty("province");
        expect(formatted.errors).toHaveProperty("phone");
        expect(formatted.errors).toHaveProperty("operatingHoursFa");
        expect(formatted.errors.phone).toContain("شماره تماس باید ۱۱ رقم");
      }
    });
  });

  describe("RBAC Permissions for New Resources", () => {
    it("allows admin and content managers to manage gallery, badges, packaging, pickup", () => {
      const adminActor: AdminIdentity = { id: "a1", name: "مدیر کل", role: "admin" };
      const contentActor: AdminIdentity = { id: "c1", name: "مدیر محتوا", role: "content" };
      const ordersActor: AdminIdentity = { id: "o1", name: "مسئول سفارش", role: "orders" };

      expect(() => assertAdminPermission(adminActor, "home_gallery", "create")).not.toThrow();
      expect(() => assertAdminPermission(contentActor, "home_gallery", "create")).not.toThrow();
      expect(() => assertAdminPermission(adminActor, "coupons", "create")).not.toThrow();
      expect(() => assertAdminPermission(ordersActor, "coupons", "create")).not.toThrow();
      expect(() => assertAdminPermission(contentActor, "coupons", "create")).toThrow();
    });
  });
});
