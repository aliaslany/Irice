import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  LEGACY_GUIDE_REDIRECTS,
  RETIRED_VARIETY_REDIRECTS,
  buildNextRedirects,
  isRedirectedGuideSlug,
  isRedirectedVarietySlug,
} from "./redirects";

const catalogMock = vi.hoisted(() => ({
  listPublicRoutes: vi.fn(),
  listGuideArticles: vi.fn(),
}));

vi.mock("../catalog/queries", () => ({
  listPublicRoutes: catalogMock.listPublicRoutes,
}));

vi.mock("../help/content", () => ({
  listGuideArticles: catalogMock.listGuideArticles,
}));

vi.mock("../../globals/site", () => ({
  SITE_URL: "https://azdast.ir",
}));

import sitemap from "../../app/sitemap";
import SupportPage from "../../app/support/page";
import robots from "../../app/robots";
import { WholesaleProductBanner } from "../../components/WholesaleSection";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SEO redirects and indexing integrity", () => {
  it("keeps all guide and variety redirects single-hop without cycles", () => {
    const rules = buildNextRedirects();
    const sources = new Set(rules.map((r) => r.source));
    expect(sources.size).toBe(rules.length);

    for (const rule of rules) {
      expect(rule.permanent).toBe(true);
      expect(rule.destination).not.toBe(rule.source);
      expect(sources.has(rule.destination)).toBe(false);
    }
  });

  it("routes retired lot certificates to their lot passports and redirects malformed /$ and /& paths", () => {
    const rules = buildNextRedirects();
    const bySource = new Map(rules.map((r) => [r.source, r.destination]));

    expect(bySource.get("/certificates/HSH-1405-02-lab.pdf")).toBe("/lot/HSH-1405-02");
    expect(bySource.get("/certificates/THM-1405-03-origin.pdf")).toBe("/lot/THM-1405-03");
    expect(bySource.get("/certificates/THM-1405-03-lab.pdf")).toBe("/lot/THM-1405-03");
    expect(bySource.get("/rice/demo-tarom-hashemi")).toBe("/rice/tarom-hashemi");
    expect(bySource.get("/$")).toBe("/");
    expect(bySource.get("/%24")).toBe("/");
    expect(bySource.get("/&")).toBe("/");
    expect(bySource.get("/%26")).toBe("/");
  });

  it("does not shadow the active tarom-hashemi product with a static redirect", () => {
    expect(isRedirectedVarietySlug("tarom-hashemi")).toBe(false);
    expect(RETIRED_VARIETY_REDIRECTS).not.toHaveProperty("tarom-hashemi");
  });

  it("excludes any redirected guide or variety slugs from sitemap.xml", async () => {
    const now = new Date("2026-11-20T00:00:00Z");
    catalogMock.listPublicRoutes.mockResolvedValue({
      varieties: [
        { slug: "tarom-hashemi", updatedAt: now },
        { slug: "domsiah", updatedAt: now },
        { slug: "demo-domsiah", updatedAt: now },
        { slug: "hashemi", updatedAt: now },
      ],
      lotCodes: [{ code: "THM-1405-03", updatedAt: now }],
    });
    catalogMock.listGuideArticles.mockResolvedValue([
      { slug: "complete-iranian-rice-guide" },
      { slug: "shipping-methods-and-pickup" },
      ...Object.keys(LEGACY_GUIDE_REDIRECTS).map((slug) => ({ slug })),
    ]);

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toContain("https://azdast.ir/rice/tarom-hashemi");
    expect(urls).toContain("https://azdast.ir/rice/domsiah");
    expect(urls).toContain("https://azdast.ir/guides/complete-iranian-rice-guide");
    expect(urls).toContain("https://azdast.ir/guides/shipping-methods-and-pickup");

    for (const legacySlug of Object.keys(LEGACY_GUIDE_REDIRECTS)) {
      expect(isRedirectedGuideSlug(legacySlug)).toBe(true);
      expect(urls).not.toContain(`https://azdast.ir/guides/${legacySlug}`);
    }
    for (const retiredSlug of Object.keys(RETIRED_VARIETY_REDIRECTS)) {
      expect(urls).not.toContain(`https://azdast.ir/rice/${retiredSlug}`);
    }
    for (const url of urls) {
      expect(url.startsWith("https://azdast.ir")).toBe(true);
    }
  });

  it("never links to retired redirecting guide URLs from /support", () => {
    const html = renderToStaticMarkup(SupportPage());

    for (const legacySlug of Object.keys(LEGACY_GUIDE_REDIRECTS)) {
      expect(html).not.toContain(`/guides/${legacySlug}`);
    }
    expect(html).toContain('href="/guides/complete-iranian-rice-guide"');
    expect(html).toContain('href="/login"');
  });

  it("allows /api/cart-summary in robots.txt and omits deprecated Googlebot host directive", () => {
    const config = robots();
    expect(config).not.toHaveProperty("host");
    const firstRule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(firstRule?.allow).toEqual(["/", "/api/cart-summary"]);
    expect(firstRule?.disallow).toContain("/api/");
  });

  it("uses hash anchors rather than ?wholesaleVariety= query links on product wholesale banners", () => {
    const html = renderToStaticMarkup(
      WholesaleProductBanner({
        varietyName: "برنج شاهدانه فجر",
        varietySlug: "fajr-sort-1405",
        supportPhoneFa: "۰۹۹۱۷۵۴۰۳۵۰",
        supportPhoneTel: "tel:09917540350",
      }),
    );
    expect(html).toContain('href="/#wholesale-fajr-sort-1405"');
    expect(html).not.toContain("?wholesaleVariety=");
  });
});
