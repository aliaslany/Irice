import { describe, expect, it } from "vitest";
import { toLatinDigits, toPersianDigits } from "../../globals/digits";

describe("user profile and OTP helpers", () => {
  it("normalizes national code digits correctly", () => {
    const rawFa = "۰۰۱۲۳۴۵۶۷۸";
    const latin = toLatinDigits(rawFa).replace(/\D/g, "");
    expect(latin).toBe("0012345678");
    expect(latin.length).toBe(10);
  });

  it("formats national code to Persian digits for display", () => {
    const latin = "0012345678";
    const fa = toPersianDigits(latin);
    expect(fa).toBe("۰۰۱۲۳۴۵۶۷۸");
  });

  it("extracts 5-digit OTP code from WebOTP credentials or SMS strings", () => {
    const samples = [
      "کد ورود از دست: 49281",
      "Your code is 49281\n@azdast.ir #49281",
      "۴۹۲۸۱",
      "49281",
      "  49281  ",
    ];

    for (const sample of samples) {
      const code = toLatinDigits(sample).replace(/\D/g, "").slice(0, 5);
      expect(code).toBe("49281");
      expect(code.length).toBe(5);
    }
  });

  it("validates email formats properly", () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    expect(emailRegex.test("user@example.com")).toBe(true);
    expect(emailRegex.test("test.name+tag@domain.co.ir")).toBe(true);
    expect(emailRegex.test("invalid-email")).toBe(false);
    expect(emailRegex.test("user@")).toBe(false);
  });
});
