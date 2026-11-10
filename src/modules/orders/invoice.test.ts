import { describe, expect, it } from "vitest";
import { computeFinancialInfo, generateQrCodeDataUrl, INVOICE_SELLER } from "./invoice";

describe("invoice module", () => {
  it("has complete seller details matching store information", () => {
    expect(INVOICE_SELLER.nameFa).toContain("از دست");
    expect(INVOICE_SELLER.addressFa).toContain("علی‌آباد کتول");
    expect(INVOICE_SELLER.postalCode).toBe("4941818025");
    expect(INVOICE_SELLER.phonePrimary).toBe("09917540350");
    expect(INVOICE_SELLER.website).toBe("azdast.ir");
  });

  it("generates a base64 QR code data URL offline", async () => {
    const dataUrl = await generateQrCodeDataUrl("https://azdast.ir/rice/hashemi");
    expect(dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(dataUrl.length).toBeGreaterThan(100);
  });

  describe("computeFinancialInfo", () => {
    describe("cancelled orders", () => {
      it("computes exact financial presentation for cancelled orders", () => {
        const info = computeFinancialInfo("cancelled", null, null);

        expect(info.state).toBe("cancelled");
        expect(info.isSettled).toBe(false);
        expect(info.documentTitleFa).toBe("صورت‌حساب ابطال‌شده");
        expect(info.documentSubtitleFa).toBe("(سفارش لغو شده — فاقد اعتبار مالی)");
        expect(info.headerBadgeFa).toBe("✕ سفارش لغو شده");
        expect(info.headerBadgeTone).toBe("danger");
        expect(info.paymentStatusFa).toBe("پرداخت ناموفق / لغوشده");
        expect(info.paymentStatusTone).toBe("danger");
        expect(info.settlementBoxTitleFa).toBe("وضعیت تسویه و پرداخت بانکی");
        expect(info.settlementStatusFa).toBe("پرداخت ناموفق / لغوشده");
        expect(info.settlementStatusTone).toBe("danger");
        expect(info.settlementNoteFa).toBe(
          "این سفارش لغو گردیده و هیچ‌گونه وجهی بابت آن تسویه نشده است.",
        );
        expect(info.stampTitleFa).toBe("سامانه صدور فاکتور");
        expect(info.stampStatusFa).toBe("باطل شد — فاقد اعتبار");
        expect(info.stampTone).toBe("danger");
        expect(info.watermarkText).toBe("سفارش لغو شده");
      });

      it("strictly obeys negative constraints for cancelled orders", () => {
        const info = computeFinancialInfo("cancelled", null, null);

        expect(info.headerBadgeFa).not.toContain("✓ تسویه‌شده و نهایی");
        expect(info.headerBadgeFa).not.toBe("✓ تسویه‌شده و نهایی");
        expect(info.paymentStatusFa).not.toContain("پرداخت موفق");
        expect(info.paymentStatusFa).not.toBe("پرداخت موفق");
        expect(info.settlementStatusFa).not.toBe("پرداخت تأییدشده و قطعی");
        expect(info.stampStatusFa).not.toBe("تسویه‌شده — تحویل انبار");
        expect(info.headerBadgeTone).not.toBe("success");
      });
    });

    describe("pending payment orders", () => {
      it("computes exact financial presentation for pending_payment orders", () => {
        const info = computeFinancialInfo("pending_payment", null, null);

        expect(info.state).toBe("pending");
        expect(info.isSettled).toBe(false);
        expect(info.documentTitleFa).toBe("پیش‌فاکتور فروش کالا");
        expect(info.documentSubtitleFa).toBe(
          "(پیش‌فاکتور غیر رسمی — غیر قابل استناد مالی)",
        );
        expect(info.headerBadgeFa).toBe("⏳ در انتظار پرداخت بانکی");
        expect(info.headerBadgeTone).toBe("warning");
        expect(info.paymentStatusFa).toBe("در انتظار پرداخت خریدار (تسویه نشده)");
        expect(info.paymentStatusTone).toBe("warning");
        expect(info.settlementBoxTitleFa).toBe("وضعیت پرداخت بانکی");
        expect(info.settlementStatusFa).toBe("در انتظار پرداخت خریدار (تسویه نشده)");
        expect(info.settlementStatusTone).toBe("warning");
        expect(info.settlementNoteFa).toBe(
          "این سند پیش‌فاکتور است و پس از تایید نهایی پرداخت از درگاه، فاکتور تسویه‌شده صادر می‌شود.",
        );
        expect(info.stampTitleFa).toBe("سامانه صدور پیش‌فاکتور");
        expect(info.stampStatusFa).toBe("پیش‌فاکتور — پرداخت‌نشده");
        expect(info.stampTone).toBe("warning");
        expect(info.watermarkText).toBe("پیش‌فاکتور");
      });

      it("strictly obeys negative constraints for pending orders", () => {
        const info = computeFinancialInfo("pending_payment", null, null);

        expect(info.headerBadgeFa).not.toContain("✓ تسویه‌شده و نهایی");
        expect(info.headerBadgeFa).not.toBe("✓ تسویه‌شده و نهایی");
        expect(info.paymentStatusFa).not.toContain("پرداخت موفق");
        expect(info.paymentStatusFa).not.toBe("پرداخت موفق");
        expect(info.settlementStatusFa).not.toBe("پرداخت تأییدشده و قطعی");
        expect(info.stampStatusFa).not.toBe("تسویه‌شده — تحویل انبار");
        expect(info.headerBadgeTone).not.toBe("success");
      });

      it("treats unfulfilled orders without paidAt as pending pre-invoices", () => {
        const infoFailed = computeFinancialInfo("payment_failed", null, null);
        expect(infoFailed.state).toBe("pending");
        expect(infoFailed.watermarkText).toBe("پیش‌فاکتور");
        expect(infoFailed.headerBadgeFa).not.toBe("✓ تسویه‌شده و نهایی");
        expect(infoFailed.paymentStatusFa).not.toBe("پرداخت موفق");

        const infoUnpaid = computeFinancialInfo("paid", null, null);
        expect(infoUnpaid.state).toBe("pending");
        expect(infoUnpaid.isSettled).toBe(false);
      });
    });

    describe("paid orders", () => {
      it("computes exact financial presentation for paid orders", () => {
        const paidAt = new Date("2026-11-09T14:30:00Z");
        const info = computeFinancialInfo("paid", paidAt, {
          status: "paid",
          verifiedAt: paidAt,
        });

        expect(info.state).toBe("paid");
        expect(info.isSettled).toBe(true);
        expect(info.documentTitleFa).toBe("صورت‌حساب فروش کالا");
        expect(info.documentSubtitleFa).toBe("(فاکتور فروش غیر رسمی)");
        expect(info.headerBadgeFa).toBe("✓ تسویه‌شده و نهایی");
        expect(info.headerBadgeTone).toBe("success");
        expect(info.paymentStatusFa).toBe("پرداخت موفق");
        expect(info.paymentStatusTone).toBe("success");
        expect(info.settlementBoxTitleFa).toBe("مشخصات تسویه و پرداخت بانکی");
        expect(info.settlementStatusFa).toBe("پرداخت تأییدشده و قطعی");
        expect(info.settlementStatusTone).toBe("success");
        expect(info.settlementNoteFa).toBe(
          "پرداخت با موفقیت توسط شبکه شتاب تایید گردید و سفارش در چرخه پردازش انبار قرار دارد.",
        );
        expect(info.stampTitleFa).toBe("سامانه صدور فاکتور رسمی");
        expect(info.stampStatusFa).toBe("تسویه‌شده — تحویل انبار");
        expect(info.stampTone).toBe("success");
        expect(info.watermarkText).toBeNull();
      });
    });

    describe("fulfilled orders", () => {
      it("computes exact financial presentation for fulfilled orders with paid badge and stamp", () => {
        const paidAt = new Date("2026-11-08T10:00:00Z");
        const info = computeFinancialInfo("fulfilled", paidAt, {
          status: "paid",
          verifiedAt: paidAt,
        });

        expect(info.state).toBe("paid");
        expect(info.isSettled).toBe(true);
        expect(info.documentTitleFa).toBe("صورت‌حساب فروش کالا");
        expect(info.documentSubtitleFa).toBe("(فاکتور فروش غیر رسمی)");
        expect(info.headerBadgeFa).toBe("✓ تسویه‌شده و نهایی");
        expect(info.headerBadgeTone).toBe("success");
        expect(info.paymentStatusFa).toBe("پرداخت موفق");
        expect(info.paymentStatusTone).toBe("success");
        expect(info.settlementBoxTitleFa).toBe("مشخصات تسویه و پرداخت بانکی");
        expect(info.settlementStatusFa).toBe("پرداخت تأییدشده و قطعی");
        expect(info.settlementStatusTone).toBe("success");
        expect(info.settlementNoteFa).toBe(
          "پرداخت با موفقیت توسط شبکه شتاب تایید گردید و سفارش در چرخه پردازش انبار قرار دارد.",
        );
        expect(info.stampTitleFa).toBe("سامانه صدور فاکتور رسمی");
        expect(info.stampStatusFa).toBe("تسویه‌شده — تحویل انبار");
        expect(info.stampTone).toBe("success");
        expect(info.watermarkText).toBeNull();
      });
    });

    describe("suspended orders", () => {
      it("handles suspended orders with warning tone and watermark", () => {
        const info = computeFinancialInfo("suspended", null, null);
        expect(info.state).toBe("suspended");
        expect(info.isSettled).toBe(false);
        expect(info.documentTitleFa).toBe("صورت‌حساب معلق");
        expect(info.headerBadgeFa).toBe("⚠️ سفارش معلق");
        expect(info.headerBadgeTone).toBe("warning");
        expect(info.watermarkText).toBe("معلق");
        expect(info.headerBadgeFa).not.toBe("✓ تسویه‌شده و نهایی");
        expect(info.paymentStatusFa).not.toBe("پرداخت موفق");
      });
    });
  });
});
