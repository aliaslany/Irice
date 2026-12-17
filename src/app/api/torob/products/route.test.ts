import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SITE_URL } from "../../../../globals/site";
import { formatTorobProductTitle, withRicePrefix } from "../../../../modules/catalog/torob-pack";

const state = vi.hoisted(() => ({
  mockEntries: [] as any[],
}));

vi.mock("../../../../modules/catalog/queries", () => ({
  listTorobProducts: vi.fn(async () => state.mockEntries),
}));

import { GET, POST } from "./route";

const hashemiVariety = {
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
};

const hashemiLot = {
  id: "lot-1",
  code: "HSH-1405-01",
  harvestYear: 1405,
  originProvince: "گیلان",
  originCity: "رشت",
};

const domsiahVariety = {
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
};

const sampleEntries = [
  {
    variety: hashemiVariety,
    lot: hashemiLot,
    sku: { id: "sku-500", packSizeG: 500, priceRial: 3_100_000 },
  },
  {
    variety: hashemiVariety,
    lot: hashemiLot,
    sku: { id: "sku-10000", packSizeG: 10000, priceRial: 58_000_000 },
  },
  {
    variety: domsiahVariety,
    lot: null,
    sku: null,
  },
];

beforeEach(() => {
  state.mockEntries = [...sampleEntries];
});

describe("Torob Products API endpoint", () => {
  it("emits every active packaging weight as a separate Torob product with exact weight & price", async () => {
    const req = new NextRequest("https://azdast.ir/api/torob/products");
    const res = await GET(req);

    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.count).toBe(3);
    expect(data.total).toBe(3);
    expect(data.max_pages).toBe(1);
    expect(data.current_page).toBe(1);
    expect(data.products).toHaveLength(3);

    const hashemiSample = data.products.find((p: any) => p.page_unique === "var-1111-500");
    expect(hashemiSample).toBeDefined();
    expect(hashemiSample.title).toBe("برنج هاشمی (پک تست ۵۰۰ گرم)");
    expect(hashemiSample.product_group_id).toBe("var-1111");
    expect(hashemiSample.current_price).toBe(310000);
    expect(hashemiSample.page_url).toBe(`${SITE_URL}/rice/hashemi?pack=500`);
    expect(hashemiSample.spec["وزن بسته"]).toBe("۵۰۰ گرم");

    const hashemi10kg = data.products.find((p: any) => p.page_unique === "var-1111-10000");
    expect(hashemi10kg).toBeDefined();
    expect(hashemi10kg.title).toBe("برنج هاشمی (کیسه ۱۰ کیلوگرم)");
    expect(hashemi10kg.subtitle).toBe("Hashemi Rice - 10kg");
    expect(hashemi10kg.current_price).toBe(5800000);
    expect(hashemi10kg.price).toBe(5800000);
    expect(hashemi10kg.old_price).toBe(5800000);
    expect(hashemi10kg.availability).toBe("instock");
    expect(hashemi10kg.category_name).toBe("برنج ایرانی");
    expect(hashemi10kg.image_link).toBe(`${SITE_URL}/media/images/hashemi.jpg`);
    expect(hashemi10kg.page_url).toBe(`${SITE_URL}/rice/hashemi?pack=10000`);
    expect(hashemi10kg.guarantee).toBe("۱۰ روز ضمانت بازگشت و پخت آزدست");
    expect(hashemi10kg.spec["وزن بسته"]).toBe("۱۰ کیلوگرم");
    expect(hashemi10kg.spec["نوع دانه"]).toBe("دانه بلند");
    expect(hashemi10kg.spec["سال برداشت"]).toBe("1405");
    expect(hashemi10kg.spec["عطر"]).toBe("بسیار بالا");

    const domsiah = data.products.find((p: any) => p.page_unique === "var-2222");
    expect(domsiah).toBeDefined();
    expect(domsiah.current_price).toBe(0);
    expect(domsiah.availability).toBe("outofstock");
    expect(domsiah.image_link).toBe(`${SITE_URL}/icon.svg`);
  });

  it("filters exact pack by page_unique parameter in GET", async () => {
    const req = new NextRequest("https://azdast.ir/api/torob/products?page_unique=var-1111-10000");
    const res = await GET(req);
    const data = await res.json();

    expect(data.count).toBe(1);
    expect(data.products[0].page_unique).toBe("var-1111-10000");
    expect(data.products[0].current_price).toBe(5800000);
  });

  it("filters exact pack by page_url preserving pack param while stripping tracking params", async () => {
    const req = new NextRequest(
      "https://azdast.ir/api/torob/products?page_url=" +
        encodeURIComponent("https://azdast.ir/rice/hashemi?pack=10000&utm_source=torob"),
    );
    const res = await GET(req);
    const data = await res.json();

    expect(data.count).toBe(1);
    expect(data.products[0].page_unique).toBe("var-1111-10000");
  });

  it("handles POST request with JSON body", async () => {
    const req = new NextRequest("https://azdast.ir/api/torob/products", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ page: 1, sort: "date_updated_desc" }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(data.count).toBe(3);
    expect(data.products[0].page_unique).toBe("var-2222");
  });

  it("handles POST request with FormData body for single pack lookup", async () => {
    const form = new FormData();
    form.append("page_unique", "var-1111-500");

    const req = new NextRequest("https://azdast.ir/api/torob/products", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    const data = await res.json();

    expect(data.count).toBe(1);
    expect(data.products[0].page_unique).toBe("var-1111-500");
  });

  it("prefixes برنج cleanly on varieties omitting it without duplicating existing برنج", async () => {
    expect(withRicePrefix("  طارم هاشمی  ")).toBe("برنج طارم هاشمی");
    expect(withRicePrefix("برنج هاشمی")).toBe("برنج هاشمی");
    expect(withRicePrefix("   ")).toBe("برنج");
    expect(formatTorobProductTitle("شاهدانه فجر سوزنی (سورت شده)", 5000)).toBe(
      "برنج شاهدانه فجر سوزنی (سورت شده) (کیسه ۵ کیلوگرم)",
    );

    state.mockEntries = [
      {
        variety: {
          ...hashemiVariety,
          id: "var-fajr",
          slug: "shahdane-fajr",
          nameFa: "شاهدانه فجر سوزنی (سورت شده)",
          nameEn: "Fajr",
        },
        lot: hashemiLot,
        sku: { id: "sku-fajr-500", packSizeG: 500, priceRial: 1_500_000 },
      },
      {
        variety: {
          ...domsiahVariety,
          id: "var-tarom",
          slug: "tarom-hashemi",
          nameFa: "طارم هاشمی",
          nameEn: "Tarom Hashemi",
        },
        lot: null,
        sku: null,
      },
      {
        variety: hashemiVariety,
        lot: hashemiLot,
        sku: { id: "sku-hashemi-5000", packSizeG: 5000, priceRial: 29_500_000 },
      },
    ];

    const res = await GET(new NextRequest("https://azdast.ir/api/torob/products"));
    const data = await res.json();

    expect(data.products.find((p: any) => p.page_unique === "var-fajr-500")?.title).toBe(
      "برنج شاهدانه فجر سوزنی (سورت شده) (پک تست ۵۰۰ گرم)",
    );
    expect(data.products.find((p: any) => p.page_unique === "var-tarom")?.title).toBe("برنج طارم هاشمی");
    expect(data.products.find((p: any) => p.page_unique === "var-1111-5000")?.title).toBe(
      "برنج هاشمی (کیسه ۵ کیلوگرم)",
    );
  });
});
