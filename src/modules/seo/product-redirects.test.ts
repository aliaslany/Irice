import { beforeEach, describe, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({ getVarietyBySlug: vi.fn(), getVarietyRedirectSlug: vi.fn() }));
vi.mock("../catalog/queries", () => ({ ...reads, getActiveProductBadges: async () => [] }));
vi.mock("../reviews/reviews", () => ({ getVarietyReviewSummary: vi.fn(), listVarietyReviews: vi.fn(), canReview: vi.fn() }));
vi.mock("../../app/lib/session", () => ({ getCurrentCustomer: async () => null }));
vi.mock("../../components/AddToCartButton", () => ({ AddToCartButton: () => "purchase-button" }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("HTTP_404"); },
  permanentRedirect: (location: string) => { throw new Error(`HTTP_308:${location}`); },
}));
import { generateMetadata } from "../../app/rice/[slug]/page";

beforeEach(() => { vi.clearAllMocks(); reads.getVarietyBySlug.mockResolvedValue(null); reads.getVarietyRedirectSlug.mockResolvedValue(null); });

describe("renamed product metadata", () => {
  it("permanently redirects an old URL to its published current URL before rendering metadata", async () => {
    reads.getVarietyRedirectSlug.mockResolvedValue("fajr-sort-1405");
    await expect(generateMetadata({ params: Promise.resolve({ slug: "fajr" }) })).rejects.toThrow("HTTP_308:/rice/fajr-sort-1405");
  });
  it("returns a real not-found response for retired products with no relevant replacement", async () => {
    await expect(generateMetadata({ params: Promise.resolve({ slug: "hashemi" }) })).rejects.toThrow("HTTP_404");
  });
});
