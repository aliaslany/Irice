"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "../../globals/errors";
import { submitGuideComment } from "../../modules/comments/guide-comments";
import type { ActionResult } from "./identity-actions";

export async function submitGuideCommentAction(formData: FormData): Promise<ActionResult> {
  const guideSlug = String(formData.get("guideSlug") ?? "").trim();
  const authorName = String(formData.get("authorName") ?? "").trim();
  const authorContact = String(formData.get("authorContact") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();
  const rawRating = formData.get("rating");
  const rating = rawRating ? Number(rawRating) : null;

  try {
    await submitGuideComment({
      guideSlug,
      authorName,
      ...(authorContact ? { authorContact } : {}),
      content,
      rating: rating && !isNaN(rating) ? rating : null,
    });
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    return { ok: false, error: "خطایی در ثبت دیدگاه رخ داد. لطفاً دوباره تلاش کنید." };
  }

  if (guideSlug) {
    revalidatePath(`/guides/${guideSlug}`);
  }
  return { ok: true };
}
