import { describe, expect, it } from "vitest";
import { numberToPersianWords } from "./words";

describe("numberToPersianWords()", () => {
  it("converts 0", () => {
    expect(numberToPersianWords(0)).toBe("صفر");
  });

  it("converts small numbers", () => {
    expect(numberToPersianWords(5)).toBe("پنج");
    expect(numberToPersianWords(14)).toBe("چهارده");
    expect(numberToPersianWords(25)).toBe("بیست و پنج");
    expect(numberToPersianWords(100)).toBe("صد");
    expect(numberToPersianWords(315)).toBe("سیصد و پانزده");
  });

  it("converts thousands and realistic prices", () => {
    expect(numberToPersianWords(1000)).toBe("یک هزار");
    expect(numberToPersianWords(25000)).toBe("بیست و پنج هزار");
    expect(numberToPersianWords(655000)).toBe("ششصد و پنجاه و پنج هزار");
    expect(numberToPersianWords(35400000)).toBe("سی و پنج میلیون و چهارصد هزار");
  });

  it("handles negative numbers and rounding", () => {
    expect(numberToPersianWords(-5000)).toBe("منفی پنج هزار");
    expect(numberToPersianWords(655000.4)).toBe("ششصد و پنجاه و پنج هزار");
  });
});
