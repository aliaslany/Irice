import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { toPersianDigits } from "../globals/digits";
import { PriceHistoryChart, type PriceHistoryPoint } from "./PriceHistoryChart";

describe("PriceHistoryChart tick formatting", () => {
  it("formats tick labels in Tomans (Rial divided by 10) with Persian digits", () => {
    // 1,200,000 Rial is 120,000 Toman -> "۱۲۰,۰۰۰"
    const tickRial = 1_200_000;
    const tickToman = Math.round(tickRial / 10);
    const formatted = toPersianDigits(tickToman.toLocaleString("en-US"));
    expect(formatted).toBe("۱۲۰,۰۰۰");
    expect(formatted).not.toBe("۱,۲۰۰,۰۰۰");
  });

  it("handles standard Iranian rice prices per kg without precision loss", () => {
    const pricesRial = [950_000, 1_000_000, 1_150_000, 1_400_000];
    const tomans = pricesRial.map((r) => toPersianDigits(Math.round(r / 10).toLocaleString("en-US")));
    expect(tomans).toEqual(["۹۵,۰۰۰", "۱۰۰,۰۰۰", "۱۱۵,۰۰۰", "۱۴۰,۰۰۰"]);
  });

  it("renders SVG with Toman ticks and no 10x raw Rial tick labels", () => {
    const points: PriceHistoryPoint[] = [
      { id: "1", effectiveFromIso: "2026-01-01T00:00:00.000Z", pricePerKgRial: 1_000_000 },
      { id: "2", effectiveFromIso: "2026-02-01T00:00:00.000Z", pricePerKgRial: 1_200_000 },
    ];
    const html = renderToStaticMarkup(React.createElement(PriceHistoryChart, { points }));

    // Ticks should display Tomans (e.g., ۱۰۰,۰۰۰ or ۱۲۰,۰۰۰)
    expect(html).toContain("۱۰۰,۰۰۰");
    expect(html).toContain("۱۲۰,۰۰۰");

    // Must NOT contain 10x Rial numbers as tick labels (۱,۰۰۰,۰۰۰ or ۱,۲۰۰,۰۰۰)
    // Note: The lastPoint label formats with formatMoney (includes "تومان"), but ticks are plain numbers
    expect(html).not.toMatch(/<text[^>]*>۱,۰۰۰,۰۰۰<\/text>/);
    expect(html).not.toMatch(/<text[^>]*>۱,۲۰۰,۰۰۰<\/text>/);
  });

  it("handles empty points safely without crashing or hanging", () => {
    const html = renderToStaticMarkup(React.createElement(PriceHistoryChart, { points: [] }));
    expect(html).toBe("");
  });
});
