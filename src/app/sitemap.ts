import type { MetadataRoute } from "next";
import { listPublicRoutes } from "../modules/catalog/queries";
import { RICE_CATEGORIES } from "../modules/catalog/categories";
import { SITE_URL } from "../globals/site";
import { listGuideArticles } from "../modules/help/content";
import { isRedirectedGuideSlug, isRedirectedVarietySlug } from "../modules/seo/redirects";

export const revalidate = 3600;

/**
 * Variety pages and SEO category pages are the primary acquisition surfaces.
 * Lot passports are listed too — they are the pages a QR scan lands on, and
 * having them indexed makes the traceability claim externally verifiable.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const categoryEntries: MetadataRoute.Sitemap = RICE_CATEGORIES.map((category) => ({
    url: `${SITE_URL}/category/${category.slug}`,
    changeFrequency: "daily",
    priority: 0.85,
  }));

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      changeFrequency: "daily",
      priority: 1.0,
    },
    ...categoryEntries,
    {
      url: `${SITE_URL}/guides`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/support`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  try {
    const [{ varieties, lotCodes }, articles] = await Promise.all([listPublicRoutes(), listGuideArticles()]);
    const indexableArticles = articles.filter((article) => !isRedirectedGuideSlug(article.slug));
    const indexableVarieties = varieties.filter((v) => !isRedirectedVarietySlug(v.slug));

    return [
      ...staticEntries,
      ...indexableArticles.map((article) => ({
        url: `${SITE_URL}/guides/${article.slug}`,
        changeFrequency: "monthly" as const,
        priority: 0.6,
      })),
      ...indexableVarieties.map((v) => ({
        url: `${SITE_URL}/rice/${v.slug}`,
        lastModified: v.updatedAt,
        changeFrequency: "daily" as const,
        priority: 0.9,
      })),
      ...lotCodes.map((l) => ({
        url: `${SITE_URL}/lot/${l.code}`,
        lastModified: l.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.4,
      })),
    ];
  } catch (error) {
    console.error("Failed to generate dynamic catalog routes for sitemap:", error);
    return staticEntries;
  }
}
