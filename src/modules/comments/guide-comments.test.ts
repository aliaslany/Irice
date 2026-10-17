import { describe, expect, it } from "vitest";
import { submitGuideComment } from "./guide-comments";
import { DomainError } from "../../globals/errors";

describe("submitGuideComment validation", () => {
  it("rejects empty author name", async () => {
    await expect(
      submitGuideComment({
        guideSlug: "choosing-rice",
        authorName: " ",
        content: "راهنمای بسیار خوبی بود.",
      }),
    ).rejects.toThrow(DomainError);
  });

  it("rejects author name with fewer than 2 characters", async () => {
    await expect(
      submitGuideComment({
        guideSlug: "choosing-rice",
        authorName: "ا",
        content: "راهنمای بسیار خوبی بود.",
      }),
    ).rejects.toThrow(DomainError);
  });

  it("rejects empty content", async () => {
    await expect(
      submitGuideComment({
        guideSlug: "choosing-rice",
        authorName: "رضا محمدی",
        content: "  ",
      }),
    ).rejects.toThrow(DomainError);
  });

  it("rejects content with fewer than 3 characters", async () => {
    await expect(
      submitGuideComment({
        guideSlug: "choosing-rice",
        authorName: "رضا محمدی",
        content: "بد",
      }),
    ).rejects.toThrow(DomainError);
  });

  it("rejects invalid star rating outside 1-5 range", async () => {
    await expect(
      submitGuideComment({
        guideSlug: "choosing-rice",
        authorName: "رضا محمدی",
        content: "ممنون از این راهنمای عالی و کاربردی.",
        rating: 6,
      }),
    ).rejects.toThrow(DomainError);

    await expect(
      submitGuideComment({
        guideSlug: "choosing-rice",
        authorName: "رضا محمدی",
        content: "ممنون از این راهنمای عالی و کاربردی.",
        rating: 0,
      }),
    ).rejects.toThrow(DomainError);
  });
});
