import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../../db/client", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({ orderBy: () => query.read(), limit: () => query.read() }),
      }),
    }),
  },
}));
import { getGuideArticleBySlug, listGuideArticles } from "./content";

beforeEach(() => { query.read.mockReset(); });

describe("database-backed editorial content", () => {
  it("leaves a deliberately empty published set empty", async () => {
    query.read.mockResolvedValue([]);
    expect(await listGuideArticles()).toEqual([]);
    expect(await getGuideArticleBySlug("choosing-rice")).toBeUndefined();
  });

  it("returns administrator-authored title, body and relationships", async () => {
    query.read.mockResolvedValue([{
      slug: "choosing-rice", title: "عنوان تغییر داده شده", summary: "خلاصه مدیر",
      category: "راهنمای سفارشی", content: "متن اول\n\nمتن دوم", sections: [], relatedSlugs: ["custom-guide"],
      heroImageUrl: "/media/images/sample-hero.webp",
      galleryImageUrls: ["/media/images/sample-hero.webp", "/media/images/sample-gallery-1.webp"],
    }]);
    expect(await getGuideArticleBySlug("choosing-rice")).toMatchObject({
      title: "عنوان تغییر داده شده", summary: "خلاصه مدیر", relatedSlugs: ["custom-guide"],
      heroImageUrl: "/media/images/sample-hero.webp",
      galleryImageUrls: ["/media/images/sample-hero.webp", "/media/images/sample-gallery-1.webp"],
      sections: [{ heading: "محتوای راهنما", paragraphs: ["متن اول", "متن دوم"] }],
    });
  });

  it("surfaces database failure instead of pretending deleted defaults returned", async () => {
    query.read.mockRejectedValue(new Error("test database unavailable"));
    await expect(listGuideArticles()).rejects.toThrow("test database unavailable");
    await expect(getGuideArticleBySlug("choosing-rice")).rejects.toThrow("test database unavailable");
  });
});
