import { NEW_TEN_GUIDES } from "../src/modules/help/guide-data";
import fs from "node:fs";
import path from "node:path";

let sql = `-- Migration/Seed: Add 10 rich guide articles with hero, gallery images, structured sections, and full text content\n\n`;

// Update existing 4 guides
sql += `-- Update existing 4 guides with images\n`;
sql += `UPDATE guide_articles SET hero_image_url = '/media/images/4b603199-360d-4d39-aae5-ee7c3b43b08a.jpg', gallery_image_urls = '["/media/images/8e2d72ff-69ec-4f55-8522-b714560664a9.jpg"]'::jsonb WHERE slug = 'crop-cycles-and-harvests';\n`;
sql += `UPDATE guide_articles SET hero_image_url = '/media/images/2bf564c5-19ca-4b05-b172-0db492400364.jpg', gallery_image_urls = '["/media/images/f2138f52-a081-466d-a08b-6504ebc659f3.jpg"]'::jsonb WHERE slug = 'broken-rice-sorting-guide';\n`;
sql += `UPDATE guide_articles SET hero_image_url = '/media/images/b0a13834-4c16-438e-a534-0e49f0ece970.jpg', gallery_image_urls = '["/media/images/be8878be-8261-43b7-be47-2dd7fce21e6c.jpg"]'::jsonb WHERE slug = 'shipping-methods-and-pickup';\n`;
sql += `UPDATE guide_articles SET hero_image_url = '/media/images/1cdfa389-61b6-44b7-a5ea-86f812e70c83.jpg', gallery_image_urls = '["/media/images/c797998c-b9dd-4891-a3e5-e1eb0f0a408f.jpg", "/media/images/a918a3e1-bc10-4dc5-b327-5913e3d4d2ad.jpg"]'::jsonb WHERE slug = 'complete-iranian-rice-guide';\n\n`;

for (const g of NEW_TEN_GUIDES) {
  const slug = g.slug.replace(/'/g, "''");
  const title = g.title.replace(/'/g, "''");
  const summary = g.summary.replace(/'/g, "''");
  const category = g.category.replace(/'/g, "''");
  const content = (g.content ?? "").replace(/'/g, "''");
  const heroImageUrl = (g.heroImageUrl ?? "").replace(/'/g, "''");
  const galleryImageUrls = JSON.stringify(g.galleryImageUrls ?? []).replace(/'/g, "''");
  const sections = JSON.stringify(g.sections ?? []).replace(/'/g, "''");
  const relatedSlugs = JSON.stringify(g.relatedSlugs ?? []).replace(/'/g, "''");
  const sortOrder = g.sortOrder;

  sql += `INSERT INTO guide_articles (id, slug, title, summary, category, content, hero_image_url, gallery_image_urls, sections, related_slugs, sort_order, is_published, created_at, updated_at)
VALUES (
  gen_random_uuid(),
  '${slug}',
  '${title}',
  '${summary}',
  '${category}',
  '${content}',
  '${heroImageUrl}',
  '${galleryImageUrls}'::jsonb,
  '${sections}'::jsonb,
  '${relatedSlugs}'::jsonb,
  ${sortOrder},
  true,
  NOW(),
  NOW()
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  summary = EXCLUDED.summary,
  category = EXCLUDED.category,
  content = EXCLUDED.content,
  hero_image_url = EXCLUDED.hero_image_url,
  gallery_image_urls = EXCLUDED.gallery_image_urls,
  sections = EXCLUDED.sections,
  related_slugs = EXCLUDED.related_slugs,
  sort_order = EXCLUDED.sort_order,
  is_published = true,
  updated_at = NOW(),
  deleted_at = null;

`;
}

const outPath = path.resolve("scripts/seed-10-new-guides.sql");
fs.writeFileSync(outPath, sql);
console.log("Successfully generated", outPath, "with", NEW_TEN_GUIDES.length, "articles.");
