import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { guideArticles } from "../../db/schema/support";
import { NEW_TEN_GUIDES } from "./articles";

const CONSOLIDATED_GUIDE_MEDIA: ReadonlyArray<{
  slug: string;
  heroImageUrl: string;
  galleryImageUrls: string[];
}> = [
  {
    slug: "crop-cycles-and-harvests",
    heroImageUrl: "/media/images/4b603199-360d-4d39-aae5-ee7c3b43b08a.jpg",
    galleryImageUrls: ["/media/images/8e2d72ff-69ec-4f55-8522-b714560664a9.jpg"],
  },
  {
    slug: "broken-rice-sorting-guide",
    heroImageUrl: "/media/images/2bf564c5-19ca-4b05-b172-0db492400364.jpg",
    galleryImageUrls: ["/media/images/f2138f52-a081-466d-a08b-6504ebc659f3.jpg"],
  },
  {
    slug: "shipping-methods-and-pickup",
    heroImageUrl: "/media/images/b0a13834-4c16-438e-a534-0e49f0ece970.jpg",
    galleryImageUrls: ["/media/images/be8878be-8261-43b7-be47-2dd7fce21e6c.jpg"],
  },
  {
    slug: "complete-iranian-rice-guide",
    heroImageUrl: "/media/images/1cdfa389-61b6-44b7-a5ea-86f812e70c83.jpg",
    galleryImageUrls: [
      "/media/images/c797998c-b9dd-4891-a3e5-e1eb0f0a408f.jpg",
      "/media/images/a918a3e1-bc10-4dc5-b327-5913e3d4d2ad.jpg",
    ],
  },
];

/**
 * Idempotently insert missing new guide articles and backfill empty default images
 * on consolidated guides without overwriting existing administrator edits or deletions.
 */
export async function ensureNewGuides(targetDb: Pick<typeof db, "insert" | "update"> = db): Promise<{
  insertedSlugs: string[];
}> {
  const insertedSlugs: string[] = [];

  for (const media of CONSOLIDATED_GUIDE_MEDIA) {
    await targetDb
      .update(guideArticles)
      .set({
        heroImageUrl: sql`coalesce(nullif(${guideArticles.heroImageUrl}, ''), ${media.heroImageUrl})`,
        galleryImageUrls: sql`case when jsonb_array_length(${guideArticles.galleryImageUrls}) = 0 then ${JSON.stringify(media.galleryImageUrls)}::jsonb else ${guideArticles.galleryImageUrls} end`,
      })
      .where(and(eq(guideArticles.slug, media.slug), isNull(guideArticles.deletedAt)));
  }

  for (const article of NEW_TEN_GUIDES) {
    const [inserted] = await targetDb
      .insert(guideArticles)
      .values({
        slug: article.slug,
        title: article.title,
        summary: article.summary,
        category: article.category,
        content: article.content ?? null,
        heroImageUrl: article.heroImageUrl ?? null,
        galleryImageUrls: [...(article.galleryImageUrls ?? [])],
        sections: article.sections.map((section) => ({
          heading: section.heading,
          paragraphs: [...section.paragraphs],
          ...(section.bullets ? { bullets: [...section.bullets] } : {}),
        })),
        relatedSlugs: [...article.relatedSlugs],
        sortOrder: article.sortOrder,
        isPublished: true,
      })
      .onConflictDoNothing({ target: guideArticles.slug })
      .returning({ slug: guideArticles.slug });

    if (inserted) {
      insertedSlugs.push(inserted.slug);
    }
  }

  return { insertedSlugs };
}
