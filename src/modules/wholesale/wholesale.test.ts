import { describe, expect, it } from "vitest";
import {
  buildWholesaleTelegramLinks,
  buildWholesaleTelegramMessage,
  normalizeIranianMobile,
  parseWholesaleWeightKg,
  WHOLESALE_TELEGRAM_USERNAME,
} from "./links";
import { wholesaleInquiryInputSchema } from "./service";

describe("wholesale telegram links & validation", () => {
  it("builds a pre-filled Telegram app URI and web fallback for @aliaslanik with the selected product", () => {
    const msg = buildWholesaleTelegramMessage({
      varietyName: "شاهدانه فجر سوزنی (سورت شده)",
      weightKg: 250,
      city: "تهران",
      contactName: "رستوران بهار",
      mobile: "09123456789",
    });
    expect(msg).toContain("شاهدانه فجر سوزنی (سورت شده)");
    expect(msg).toContain("۲۵۰ کیلوگرم");
    expect(msg).toContain("تهران");
    expect(msg).toContain("رستوران بهار");

    const links = buildWholesaleTelegramLinks({
      varietyName: "شاهدانه فجر سوزنی (سورت شده)",
      weightKg: 250,
    });
    expect(links.appUrl.startsWith(`tg://resolve?domain=${WHOLESALE_TELEGRAM_USERNAME}&text=`)).toBe(true);
    expect(links.webUrl.startsWith(`https://t.me/${WHOLESALE_TELEGRAM_USERNAME}?text=`)).toBe(true);
    expect(decodeURIComponent(links.appUrl.split("text=")[1]!)).toContain("شاهدانه فجر سوزنی (سورت شده)");
  });

  it("normalizes Persian/Arabic numerals in weight and Iranian mobile numbers", () => {
    expect(parseWholesaleWeightKg("۲۵۰")).toBe(250);
    expect(parseWholesaleWeightKg("1,500")).toBe(1500);
    expect(normalizeIranianMobile("۰۹۱۲ ۳۴۵ ۶۷۸۹")).toBe("09123456789");
    expect(normalizeIranianMobile("+989123456789")).toBe("09123456789");
  });

  it("enforces >= 100 kg and valid Iranian mobile in wholesaleInquiryInputSchema", () => {
    const valid = wholesaleInquiryInputSchema.safeParse({
      varietyName: "شاهدانه صدری دمسیاه",
      varietySlug: "domsiah",
      weightKg: "۱۵۰",
      contactName: "علی محمدی",
      mobile: "۰۹۱۲۳۴۵۶۷۸۹",
      city: "اصفهان",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.weightKg).toBe(150);
      expect(valid.data.mobile).toBe("09123456789");
    }

    const tooLight = wholesaleInquiryInputSchema.safeParse({
      varietyName: "دمسیاه",
      weightKg: 90,
      contactName: "علی",
      mobile: "09123456789",
    });
    expect(tooLight.success).toBe(false);

    const badMobile = wholesaleInquiryInputSchema.safeParse({
      varietyName: "دمسیاه",
      weightKg: 100,
      contactName: "علی",
      mobile: "12345",
    });
    expect(badMobile.success).toBe(false);
  });
});
