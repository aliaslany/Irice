import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({
  mockCards: [] as any[],
}));

vi.mock("../../../../modules/catalog/queries", () => ({
  listVarietyCards: vi.fn(async () => state.mockCards),
}));

import { GET, POST } from "./route";

const sampleCards = [
  {
    variety: {
      id: "var-1111",
      slug: "hashemi",
      nameFa: "برنج هاشمی",
      nameEn: "Hashemi Rice",
      grainType: "long",
      summaryFa: "رقم اصیل گیلان",
      attributes: { "عطر": "بسیار بالا" },
      heroImageUrl: "/media/images/hashemi.jpg",
      galleryImageUrls: ["/media/images/hashemi-2.jpg"],
      createdAt: new Date("2026-01-01T10:00:00Z"),
      updatedAt: new Date("2026-01-02T10:00:00Z"),
    },
    fromPricePerKgRial: 5800000,
    minPackPriceRial: 2080000, // 208,000 Toman
    availablePackSizesG: [350, 1000, 10000],
    latestHarvestYear: 1405,
    inStock: true,
  },
  {
    variety: {
      id: "var-2222",
      slug: "domsiah",
      nameFa: "برنج دمسیاه",
      nameEn: "Domsiah Rice",
      grainType: "long",
      summaryFa: "دانه کشیده و عالی",
      attributes: {},
      heroImageUrl: null,
      galleryImageUrls: [],
      createdAt: new Date("2026-01-03T10:00:00Z"),
      updatedAt: new Date("2026-01-04T10:00:00Z"),
    },
    fromPricePerKgRial: null,
    minPackPriceRial: null,
    availablePackSizesG: [],
    latestHarvestYear: null,
    inStock: false,
  },
];

beforeEach(() => {
  state.mockCards = [...sampleCards];
});

describe("Torob Products API endpoint", () => {
  it("returns product list for GET request matching Torob specifications", async () => {
    const req = new NextRequest("https://azdast.ir/api/torob/products");
    const res = await GET(req);

    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.count).toBe(2);
    expect(data.total).toBe(2);
    expect(data.max_pages).toBe(1);
    expect(data.current_page).toBe(1);
    expect(data.products).toHaveLength(2);

    const hashemi = data.products.find((p: any) => p.page_unique === "var-1111");
    expect(hashemi).toBeDefined();
    expect(hashemi.title).toBe("برنج هاشمی");
    expect(hashemi.subtitle).toBe("Hashemi Rice");
    expect(hashemi.current_price).toBe(208000); // 2,080,000 Rial / 10 = 208,000 Toman
    expect(hashemi.price).toBe(208000);
    expect(hashemi.old_price).toBe(208000);
    expect(hashemi.availability).toBe("instock");
    expect(hashemi.category_name).toBe("برنج ایرانی");
    expect(hashemi.image_link).toBe("https://azdast.ir/media/images/hashemi.jpg");
    expect(hashemi.page_url).toBe("https://azdast.ir/rice/hashemi");
    expect(hashemi.guarantee).toBe("۱۰ روز ضمانت بازگشت و پخت آزدست");
    expect(hashemi.spec["نوع دانه"]).toBe("دانه بلند");
    expect(hashemi.spec["سال برداشت"]).toBe("1405");
    expect(hashemi.spec["عطر"]).toBe("بسیار بالا");

    const domsiah = data.products.find((p: any) => p.page_unique === "var-2222");
    expect(domsiah).toBeDefined();
    expect(domsiah.current_price).toBe(0);
    expect(domsiah.availability).toBe("outofstock");
    expect(domsiah.image_link).toBe("https://azdast.ir/icon.svg"); // fallback image
  });

  it("filters product by page_unique parameter in GET", async () => {
    const req = new NextRequest("https://azdast.ir/api/torob/products?page_unique=var-1111");
    const res = await GET(req);
    const data = await res.json();

    expect(data.count).toBe(1);
    expect(data.products[0].page_unique).toBe("var-1111");
  });

  it("filters product by page_url parameter (with query params stripped)", async () => {
    const req = new NextRequest(
      "https://azdast.ir/api/torob/products?page_url=https://azdast.ir/rice/hashemi?utm_source=torob"
    );
    const res = await GET(req);
    const data = await res.json();

    expect(data.count).toBe(1);
    expect(data.products[0].page_unique).toBe("var-1111");
  });

  it("handles POST request with JSON body", async () => {
    const req = new NextRequest("https://azdast.ir/api/torob/products", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ page: 1, sort: "date_updated_desc" }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(data.count).toBe(2);
    // domsiah was updated 2026-01-04, hashemi was updated 2026-01-02
    expect(data.products[0].page_unique).toBe("var-2222");
  });

  it("handles POST request with FormData body for single product lookup", async () => {
    const form = new FormData();
    form.append("page_unique", "var-1111");

    const req = new NextRequest("https://azdast.ir/api/torob/products", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    const data = await res.json();

    expect(data.count).toBe(1);
    expect(data.products[0].page_unique).toBe("var-1111");
  });
});
