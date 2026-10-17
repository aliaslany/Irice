import { and, avg, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "../../db/client";
import { guideComments, type GuideComment } from "../../db/schema/index";
import { DomainError } from "../../globals/errors";

export interface GuideCommentSummary {
  count: number;
  averageRating: number | null;
}

export interface FormattedGuideComment {
  id: string;
  authorName: string;
  content: string;
  rating: number | null;
  createdAt: Date;
}

/**
 * List all published, non-deleted comments for a specific guide article.
 */
export async function listGuideComments(guideSlug: string): Promise<FormattedGuideComment[]> {
  const rows = await db
    .select({
      id: guideComments.id,
      authorName: guideComments.authorName,
      content: guideComments.content,
      rating: guideComments.rating,
      createdAt: guideComments.createdAt,
    })
    .from(guideComments)
    .where(
      and(
        eq(guideComments.guideSlug, guideSlug),
        eq(guideComments.isPublished, true),
        isNull(guideComments.deletedAt),
      ),
    )
    .orderBy(desc(guideComments.createdAt));

  return rows;
}

/**
 * Calculate the count and average rating for a guide article.
 */
export async function getGuideCommentSummary(guideSlug: string): Promise<GuideCommentSummary> {
  const [row] = await db
    .select({
      totalCount: count(guideComments.id),
      avgRating: avg(guideComments.rating),
    })
    .from(guideComments)
    .where(
      and(
        eq(guideComments.guideSlug, guideSlug),
        eq(guideComments.isPublished, true),
        isNull(guideComments.deletedAt),
      ),
    );

  const total = Number(row?.totalCount ?? 0);
  const avgVal = row?.avgRating !== null && row?.avgRating !== undefined ? Number(row.avgRating) : null;

  return {
    count: total,
    averageRating: avgVal !== null && !isNaN(avgVal) ? Math.round(avgVal * 10) / 10 : null,
  };
}

/**
 * Submit a new comment or reader inquiry for a guide article.
 */
export async function submitGuideComment(params: {
  guideSlug: string;
  authorName: string;
  authorContact?: string;
  content: string;
  rating?: number | null;
}): Promise<GuideComment> {
  const authorName = params.authorName.trim();
  const content = params.content.trim();
  const authorContact = params.authorContact?.trim() || null;
  const rating = params.rating !== undefined && params.rating !== null ? Number(params.rating) : null;

  if (!params.guideSlug.trim()) {
    throw new DomainError("VALIDATION", "راهنما نامعتبر است.");
  }
  if (!authorName || authorName.length < 2) {
    throw new DomainError("VALIDATION", "لطفاً نام و نام خانوادگی خود را کامل وارد کنید (حداقل ۲ حرف).");
  }
  if (!content || content.length < 3) {
    throw new DomainError("VALIDATION", "متن نظر یا دیدگاه باید حداقل ۳ حرف باشد.");
  }
  if (rating !== null) {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new DomainError("VALIDATION", "امتیاز باید عددی بین ۱ تا ۵ باشد.");
    }
  }

  const [created] = await db
    .insert(guideComments)
    .values({
      guideSlug: params.guideSlug,
      authorName,
      authorContact,
      content,
      rating,
      isPublished: true,
    })
    .returning();

  if (!created) {
    throw new Error("خطا در ذخیره‌سازی نظر");
  }

  return created;
}
