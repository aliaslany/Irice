import { describe, expect, it } from "vitest";
import { formatMoneyInput, normalizeMoneyDigits, parseMoneyInput } from "./money-input";

describe("admin toman editing boundary", () => {
  it("accepts grouped Persian and Arabic digits without changing the API's rial unit", () => {
    expect(normalizeMoneyDigits("۶۱۸٬۰۰۰")).toBe("618000");
    expect(parseMoneyInput("۶۱۸٬۰۰۰")).toBe(6180000);
    expect(parseMoneyInput("٦١٨٬٠٠٠")).toBe(6180000);
    expect(parseMoneyInput("618,000")).toBe(6180000);
    expect(formatMoneyInput(6180000)).toBe("618,000");
  });
  it("preserves coupon fields already stored in toman", () => {
    expect(parseMoneyInput("۲۰۰٬۰۰۰", "toman")).toBe(200000);
    expect(formatMoneyInput(200000, "toman")).toBe("200,000");
  });
  it("keeps optional blanks empty and invalid input visible for validation", () => {
    expect(parseMoneyInput("")).toBeNull();
    expect(formatMoneyInput(null)).toBe("");
    expect(parseMoneyInput("۱۲abc")).toBe("۱۲abc");
    expect(parseMoneyInput("۱۲٫۲۳")).toBe("۱۲٫۲۳");
    expect(formatMoneyInput("۱۲٫۲۳")).toBe("۱۲٫۲۳");
    expect(parseMoneyInput("9007199254740991000")).toBe("9007199254740991000");
  });
  it("retains sub-toman rial amounts without rounding accounting values", () => {
    expect(formatMoneyInput(12345)).toBe("1,234.5");
    expect(parseMoneyInput("۱٬۲۳۴٫۵")).toBe(12345);
  });
});
