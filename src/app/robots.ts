import type { MetadataRoute } from "next";
import { SITE_URL } from "../globals/site";

/**
 * Crawl the catalog, never the private surface. The noindex meta on these
 * pages already keeps them out of results; disallowing them here also stops
 * crawl budget being spent on pages that only ever redirect a logged-out bot
 * to a login form.
 *
 * `/certificates/file/` stays crawlable on purpose: the lab reports are the
 * public evidence behind the lot passports.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // Allow /api/cart-summary so Googlebot WRS renders pages without
        // blocked-resource errors; noindex headers prevent indexing that JSON.
        allow: ["/", "/api/cart-summary"],
        disallow: ["/admin", "/api/", "/cart", "/checkout", "/account", "/orders/", "/pay/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
