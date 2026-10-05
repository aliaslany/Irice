/**
 * The public site origin, used for absolute URLs in metadata, the sitemap,
 * robots.txt and structured data. The one place the production domain is
 * written down — SITE_URL from the environment always wins.
 */
export const SITE_URL = process.env.SITE_URL ?? "https://azdast.ir";
