import { readFile } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, type Transaction } from "../../db/client";
import { guideArticles, productBadges } from "../../db/schema/index";
import { GUIDE_ARTICLES } from "./content";
import { NEW_TEN_GUIDES } from "./guide-data";

async function isolatedTables(tx: Transaction) {
  for (const table of ["guide_articles", "product_badges"]) {
    await tx.execute(sql.raw(`CREATE TEMP TABLE "${table}" (LIKE public."${table}" INCLUDING ALL) ON COMMIT DROP`));
  }
}

async function migrateEditorial(tx: Transaction) {
  const migration = await readFile(new URL("../../../drizzle/0016_default_editorial_content.sql", import.meta.url), "utf8");
  for (const statement of migration.split("--> statement-breakpoint")) {
    if (statement.trim()) await tx.execute(sql.raw(statement));
  }
}

describe("persisted editorial defaults", () => {
  it("persists the existing guide copy and exact badge text once", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      await migrateEditorial(tx);
      await migrateEditorial(tx);
      const legacyBuiltIns = GUIDE_ARTICLES.slice(NEW_TEN_GUIDES.length);
      const guides = await tx.select().from(guideArticles).orderBy(guideArticles.sortOrder);
      expect(guides).toHaveLength(legacyBuiltIns.length);
      for (const [i, article] of legacyBuiltIns.entries()) {
        expect(guides[i]).toMatchObject({
          slug: article.slug, title: article.title, summary: article.summary, category: article.category,
          sections: article.sections, relatedSlugs: article.relatedSlugs, sortOrder: i + 1, isPublished: true,
        });
      }
      expect(await tx.select().from(productBadges).orderBy(productBadges.sortOrder)).toMatchObject([
        { titleFa: "ضمانت ۱۰ روزه پخت", subtitleFa: "امکان مرجوعی بی‌قیدوشرط کیسه", iconEmoji: "🛡️" },
        { titleFa: "۱۰۰٪ یکدست و خالص", subtitleFa: "بدون هیچ‌گونه اختلاط", iconEmoji: "🌾" },
        { titleFa: "کیسه متقال سنتی", subtitleFa: "محافظ عطر و رطوبت برنج", iconEmoji: "📦" },
      ]);
    });
  });

  it("preserves edited and unpublished/deleted records without adding built-ins", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      await tx.insert(guideArticles).values({
        slug: "choosing-rice", title: "نسخه مدیر", summary: "خلاصه اختصاصی", category: "سفارشی",
        content: "این نوشته حذف شده است", isPublished: false, deletedAt: new Date(),
      });
      await tx.insert(productBadges).values({ titleFa: "نشان حذف‌شده", subtitleFa: "متن مدیر", isActive: false, deletedAt: new Date() });
      await migrateEditorial(tx);
      const guides = await tx.select().from(guideArticles);
      expect(guides).toHaveLength(1);
      expect(guides[0]).toMatchObject({ title: "نسخه مدیر", content: "این نوشته حذف شده است", isPublished: false });
      expect(guides[0]?.deletedAt).toBeInstanceOf(Date);
      const badges = await tx.select().from(productBadges);
      expect(badges).toHaveLength(1);
      expect(badges[0]).toMatchObject({ titleFa: "نشان حذف‌شده", isActive: false });
      expect(badges[0]?.deletedAt).toBeInstanceOf(Date);
    });
  });

  it("leaves a later admin edit intact when the SQL is replayed", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      await migrateEditorial(tx);
      await tx.update(guideArticles).set({ title: "ویرایش پس از انتقال", isPublished: false }).where(eq(guideArticles.slug, "choosing-rice"));
      await tx.update(productBadges).set({ isActive: false });
      await migrateEditorial(tx);
      expect(await tx.select().from(guideArticles).where(eq(guideArticles.slug, "choosing-rice"))).toMatchObject([{ title: "ویرایش پس از انتقال", isPublished: false }]);
      expect((await tx.select().from(productBadges)).every((row) => row.isActive === false)).toBe(true);
    });
  });
});
