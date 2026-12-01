import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { guideArticles } from "../../db/schema/index";
import { NEW_TEN_GUIDES } from "./articles";
import { ensureNewGuides } from "./ensure-new-guides";

async function resetDb() {
  await db.execute("truncate table guide_articles restart identity cascade");
}

beforeEach(resetDb);
afterAll(resetDb);

describe("ensureNewGuides()", () => {
  it("inserts all 10 new guides cleanly and stays idempotent while preserving admin edits", async () => {
    await db.insert(guideArticles).values({
      slug: "complete-iranian-rice-guide",
      title: "راهنمای جامع",
      summary: "خلاصه",
      category: "راهنما",
      heroImageUrl: null,
      galleryImageUrls: [],
      isPublished: true,
    });
    await db.insert(guideArticles).values({
      slug: "crop-cycles-and-harvests",
      title: "چین‌ها",
      summary: "خلاصه",
      category: "راهنما",
      heroImageUrl: "/media/images/custom-admin-hero.jpg",
      galleryImageUrls: ["/media/images/custom-admin-gallery.jpg"],
      isPublished: true,
    });

    const first = await ensureNewGuides();
    expect(first.insertedSlugs).toHaveLength(NEW_TEN_GUIDES.length);

    const [backfilled] = await db
      .select()
      .from(guideArticles)
      .where(eq(guideArticles.slug, "complete-iranian-rice-guide"));
    expect(backfilled?.heroImageUrl).toBe("/media/images/1cdfa389-61b6-44b7-a5ea-86f812e70c83.jpg");
    expect(backfilled?.galleryImageUrls).toEqual([
      "/media/images/c797998c-b9dd-4891-a3e5-e1eb0f0a408f.jpg",
      "/media/images/a918a3e1-bc10-4dc5-b327-5913e3d4d2ad.jpg",
    ]);

    const [untouched] = await db
      .select()
      .from(guideArticles)
      .where(eq(guideArticles.slug, "crop-cycles-and-harvests"));
    expect(untouched?.heroImageUrl).toBe("/media/images/custom-admin-hero.jpg");
    expect(untouched?.galleryImageUrls).toEqual(["/media/images/custom-admin-gallery.jpg"]);

    // Admin customizes or unpublishes/soft-deletes one of the 10 new guides.
    const editedSlug = NEW_TEN_GUIDES[0]!.slug;
    await db
      .update(guideArticles)
      .set({ title: "عنوان ویرایش‌شده مدیر", isPublished: false, deletedAt: new Date() })
      .where(eq(guideArticles.slug, editedSlug));

    const second = await ensureNewGuides();
    expect(second.insertedSlugs).toEqual([]);

    const [preserved] = await db.select().from(guideArticles).where(eq(guideArticles.slug, editedSlug));
    expect(preserved?.title).toBe("عنوان ویرایش‌شده مدیر");
    expect(preserved?.isPublished).toBe(false);
    expect(preserved?.deletedAt).toBeInstanceOf(Date);
  });
});
