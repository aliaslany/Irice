import { NextRequest, NextResponse } from "next/server";
import { listTorobProducts, type TorobOfferEntry } from "../../../../modules/catalog/queries";
import {
  formatTorobProductTitle,
  parsePackSizeParam,
  torobPackUniqueId,
  withRicePrefix,
} from "../../../../modules/catalog/torob-pack";
import { grainTypeLabel } from "../../../../modules/seo/structured-data";
import { formatWeight, grams } from "../../../../globals/weight";
import { SITE_URL } from "../../../../globals/site";

export const revalidate = 60;

const TOROB_GUARANTEE = "۱۰ روز ضمانت بازگشت و پخت آزدست";
const PAGE_SIZE = 100;

function toAbsoluteUrl(url: string | null | undefined): string {
  if (!url) return `${SITE_URL}/icon.svg`;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function normalizeUrl(urlStr: string): string {
  try {
    const parsed = new URL(urlStr, SITE_URL);
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
    const pack = parsePackSizeParam(parsed.searchParams.get("pack"));
    return pack !== null ? `${path}?pack=${pack}` : path;
  } catch {
    return urlStr.trim().replace(/\?.*$/, "").replace(/\/+$/, "").toLowerCase();
  }
}

interface TorobProduct {
  product_id: string;
  page_unique: string;
  product_group_id: string;
  title: string;
  subtitle: string;
  current_price: number;
  price: number;
  old_price: number;
  availability: "instock" | "outofstock";
  category_name: string;
  image_link: string;
  image_links: string[];
  page_url: string;
  short_desc: string;
  spec: Record<string, string>;
  guarantee: string;
  date_added: string;
  date_updated: string;
}

function formatProduct(entry: TorobOfferEntry): TorobProduct {
  const { variety, lot, sku } = entry;
  const inStock = sku !== null && lot !== null;

  const priceToman = inStock ? Math.round(sku.priceRial / 10) : 0;
  const pageUnique = inStock ? torobPackUniqueId(variety.id, sku.packSizeG) : String(variety.id);
  const pageUrl = inStock
    ? `${SITE_URL}/rice/${variety.slug}?pack=${sku.packSizeG}`
    : `${SITE_URL}/rice/${variety.slug}`;

  const title = inStock ? formatTorobProductTitle(variety.nameFa, sku.packSizeG) : withRicePrefix(variety.nameFa);
  const packEn = inStock ? (sku.packSizeG < 1000 ? `${sku.packSizeG}g` : `${sku.packSizeG / 1000}kg`) : "";
  const subtitle = variety.nameEn
    ? (packEn ? `${variety.nameEn} - ${packEn}` : variety.nameEn)
    : packEn;

  const heroImage = variety.heroImageUrl ? toAbsoluteUrl(variety.heroImageUrl) : null;
  const galleryImages = (variety.galleryImageUrls ?? []).map(toAbsoluteUrl);
  const images = heroImage
    ? [heroImage, ...galleryImages.filter((img) => img !== heroImage)]
    : galleryImages.length > 0
      ? galleryImages
      : [`${SITE_URL}/icon.svg`];

  const spec: Record<string, string> = {
    "نوع دانه": grainTypeLabel(variety.grainType),
  };
  if (inStock) {
    spec["وزن بسته"] = formatWeight(grams(sku.packSizeG));
    spec["سال برداشت"] = String(lot.harvestYear);
    spec["خاستگاه"] = `${lot.originCity}، ${lot.originProvince}`;
    spec["کد محموله"] = lot.code;
  }
  if (variety.attributes && typeof variety.attributes === "object") {
    for (const [k, v] of Object.entries(variety.attributes)) {
      if (typeof v === "string" && v.trim()) {
        spec[k] = v.trim();
      }
    }
  }

  return {
    product_id: pageUnique,
    page_unique: pageUnique,
    product_group_id: String(variety.id),
    title,
    subtitle,
    current_price: priceToman,
    price: priceToman,
    old_price: priceToman,
    availability: inStock ? "instock" : "outofstock",
    category_name: "برنج ایرانی",
    image_link: images[0] ?? `${SITE_URL}/icon.svg`,
    image_links: images,
    page_url: pageUrl,
    short_desc: (variety.summaryFa ?? "").slice(0, 500),
    spec,
    guarantee: TOROB_GUARANTEE,
    date_added: variety.createdAt.toISOString(),
    date_updated: variety.updatedAt.toISOString(),
  };
}

interface RequestParams {
  page: number;
  sort?: string | undefined;
  pageUniques: string[];
  pageUrls: string[];
}

async function extractParams(request: NextRequest): Promise<RequestParams> {
  const url = new URL(request.url);
  const query = url.searchParams;

  let pageStr = query.get("page") ?? "1";
  let sort = query.get("sort") ?? undefined;
  const pageUniques: string[] = [];
  const pageUrls: string[] = [];

  const qUnique = query.get("page_unique");
  if (qUnique) pageUniques.push(qUnique);
  const qUniques = query.getAll("page_uniques");
  if (qUniques.length > 0) pageUniques.push(...qUniques);

  const qUrl = query.get("page_url");
  if (qUrl) pageUrls.push(qUrl);
  const qUrls = query.getAll("page_urls");
  if (qUrls.length > 0) pageUrls.push(...qUrls);

  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        const body = await request.json();
        if (body && typeof body === "object") {
          if (body.page !== undefined) pageStr = String(body.page);
          if (body.sort !== undefined) sort = String(body.sort);
          if (typeof body.page_unique === "string") pageUniques.push(body.page_unique);
          if (Array.isArray(body.page_uniques)) {
            pageUniques.push(...body.page_uniques.map(String));
          }
          if (typeof body.page_url === "string") pageUrls.push(body.page_url);
          if (Array.isArray(body.page_urls)) {
            pageUrls.push(...body.page_urls.map(String));
          }
        }
      } catch {
        // Ignore JSON parse errors and fallback to query params
      }
    } else if (
      contentType.includes("multipart/form-data") ||
      contentType.includes("application/x-www-form-urlencoded")
    ) {
      try {
        const formData = await request.formData();
        const fPage = formData.get("page");
        if (fPage) pageStr = String(fPage);
        const fSort = formData.get("sort");
        if (fSort) sort = String(fSort);

        const fUnique = formData.get("page_unique");
        if (fUnique) pageUniques.push(String(fUnique));
        const fUniques = formData.getAll("page_uniques");
        if (fUniques.length > 0) pageUniques.push(...fUniques.map(String));

        const fUrl = formData.get("page_url");
        if (fUrl) pageUrls.push(String(fUrl));
        const fUrls = formData.getAll("page_urls");
        if (fUrls.length > 0) pageUrls.push(...fUrls.map(String));
      } catch {
        // Fallback
      }
    }
  }

  const page = Math.max(1, parseInt(pageStr, 10) || 1);
  return { page, sort, pageUniques, pageUrls };
}

async function handleTorobRequest(request: NextRequest): Promise<NextResponse> {
  const { page, sort, pageUniques, pageUrls } = await extractParams(request);

  const entries = await listTorobProducts();

  let matchedEntries = entries;

  if (pageUniques.length > 0 || pageUrls.length > 0) {
    const uniqueSet = new Set(pageUniques.map((u) => u.trim().toLowerCase()));
    const normalizedUrls = new Set(pageUrls.map(normalizeUrl));

    matchedEntries = entries.filter((entry) => {
      const vid = String(entry.variety.id).toLowerCase();
      const slug = entry.variety.slug.toLowerCase();
      const packUnique = entry.sku
        ? torobPackUniqueId(entry.variety.id, entry.sku.packSizeG).toLowerCase()
        : vid;

      if (uniqueSet.has(packUnique) || uniqueSet.has(vid) || uniqueSet.has(slug)) return true;

      const path = `/rice/${slug}`;
      const packPath = entry.sku ? `${path}?pack=${entry.sku.packSizeG}` : path;
      if (normalizedUrls.has(packPath) || normalizedUrls.has(path) || normalizedUrls.has(slug)) {
        return true;
      }

      return false;
    });
  }

  if (sort === "date_updated_desc") {
    matchedEntries.sort((a, b) => b.variety.updatedAt.getTime() - a.variety.updatedAt.getTime());
  } else if (sort === "product_id_desc") {
    matchedEntries.sort((a, b) => {
      const idA = a.sku ? torobPackUniqueId(a.variety.id, a.sku.packSizeG) : String(a.variety.id);
      const idB = b.sku ? torobPackUniqueId(b.variety.id, b.sku.packSizeG) : String(b.variety.id);
      return idB.localeCompare(idA);
    });
  } else {
    matchedEntries.sort((a, b) => b.variety.createdAt.getTime() - a.variety.createdAt.getTime());
  }

  const total = matchedEntries.length;
  const maxPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const startIndex = (page - 1) * PAGE_SIZE;
  const paginated = matchedEntries.slice(startIndex, startIndex + PAGE_SIZE);

  const products = paginated.map(formatProduct);

  const responseBody = {
    count: total,
    total,
    max_pages: maxPages,
    current_page: page,
    products,
  };

  return NextResponse.json(responseBody, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    },
  });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleTorobRequest(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleTorobRequest(request);
}
