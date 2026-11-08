import { describe, expect, it } from "vitest";
import { generateQrCodeDataUrl, INVOICE_SELLER } from "./invoice";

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
});
