export interface GuideItemData {
  slug: string;
  title: string;
  summary: string;
  category: string;
  content?: string | null;
  heroImageUrl?: string | null;
  galleryImageUrls?: readonly string[];
  sortOrder: number;
  relatedSlugs: readonly string[];
  sections: {
    heading: string;
    paragraphs: readonly string[];
    bullets?: readonly string[] | undefined;
  }[];
}

export type GuideArticle = GuideItemData;

export { NEW_TEN_GUIDES } from "./articles";
