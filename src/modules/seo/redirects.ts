export interface PermanentRedirectRule {
  source: string;
  destination: string;
  permanent: true;
}

/**
 * Legacy guide slugs retired during the editorial consolidation, mapped
 * directly to their single-hop canonical destinations.
 */
export const LEGACY_GUIDE_REDIRECTS: Readonly<Record<string, string>> = {
  "shipping-and-delivery": "/guides/shipping-methods-and-pickup",
  "storing-rice": "/guides/complete-iranian-rice-guide",
  "cooking-rice": "/guides/complete-iranian-rice-guide",
  "choosing-rice": "/guides/complete-iranian-rice-guide",
  "rice-passport": "/guides/complete-iranian-rice-guide",
  "ordering-and-payment": "/guides/complete-iranian-rice-guide",
  "returns-and-refunds": "/guides/shipping-methods-and-pickup",
  "login-and-account": "/support",
};

/**
 * Retired demo or obsolete product slugs redirected to live equivalents.
 * Active catalog slugs (e.g. `tarom-hashemi`) must never appear here, because
 * Next.js config redirects execute before dynamic database lookups.
 */
export const RETIRED_VARIETY_REDIRECTS: Readonly<Record<string, string>> = {
  "demo-domsiah": "/rice/domsiah",
  "demo-tarom-hashemi": "/rice/tarom-hashemi",
  hashemi: "/rice/domsiah",
  "demo-hashemi": "/rice/domsiah",
  "demo-fajr": "/rice/fajr-sort-1405",
};

/** Legacy illustrative certificate PDF URLs retired from the seed catalog. */
export const LEGACY_CERTIFICATE_REDIRECTS: ReadonlyArray<{ source: string; destination: string }> = [
  { source: "/certificates/HSH-1405-02-lab.pdf", destination: "/lot/HSH-1405-02" },
  { source: "/certificates/THM-1405-03-origin.pdf", destination: "/lot/THM-1405-03" },
  { source: "/certificates/THM-1405-03-lab.pdf", destination: "/lot/THM-1405-03" },
  { source: "/certificates/:file(DEMO-.*)", destination: "/" },
];

/**
 * Malformed single-character paths occasionally requested when crawlers parse
 * Next.js RSC/JS payloads (`/$`, `/&` and their percent-encoded equivalents).
 */
export const MALFORMED_CRAWLER_REDIRECTS: ReadonlyArray<{ source: string; destination: string }> = [
  { source: "/$", destination: "/" },
  { source: "/%24", destination: "/" },
  { source: "/&", destination: "/" },
  { source: "/%26", destination: "/" },
];

export function isRedirectedGuideSlug(slug: string): boolean {
  return Object.hasOwn(LEGACY_GUIDE_REDIRECTS, slug);
}

export function isRedirectedVarietySlug(slug: string): boolean {
  return Object.hasOwn(RETIRED_VARIETY_REDIRECTS, slug);
}

/** Build permanent Next.js config redirect rules from the canonical SEO maps. */
export function buildNextRedirects(): PermanentRedirectRule[] {
  const guideRules: PermanentRedirectRule[] = Object.entries(LEGACY_GUIDE_REDIRECTS).map(
    ([slug, destination]) => ({
      source: `/guides/${slug}`,
      destination,
      permanent: true,
    }),
  );

  const varietyRules: PermanentRedirectRule[] = Object.entries(RETIRED_VARIETY_REDIRECTS).map(
    ([slug, destination]) => ({
      source: `/rice/${slug}`,
      destination,
      permanent: true,
    }),
  );

  const staticRules: PermanentRedirectRule[] = [
    ...LEGACY_CERTIFICATE_REDIRECTS,
    ...MALFORMED_CRAWLER_REDIRECTS,
  ].map(({ source, destination }) => ({
    source,
    destination,
    permanent: true,
  }));

  return [...guideRules, ...varietyRules, ...staticRules];
}
