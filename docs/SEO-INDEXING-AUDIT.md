# Search Console indexing review — 26 October 2026

این بررسی، نشانی‌های اعلام‌شده را روی سایت عمومی و تنظیمات سورس بررسی می‌کند. اصلاحات زیر برای نسخه جدید آماده شده‌اند؛ انتشار روی VPS و تغییر گزارش‌های گوگل هنوز تأیید نشده است. صفحات خصوصی باید همچنان خارج از ایندکس بمانند.

## Evidence and scope

Read public pages with Firecrawl (fresh fetch, raw HTML, complete content and links) and corroborated the reported URLs with direct HTTP requests on 26 October 2026. Inspected `/`, `/robots.txt`, `/sitemap.xml`, `/rice/fajr-sort-1405`, `/lot/THM-1405-03`, `/login`, the filtered homepage and all ten supplied 404 URLs. This is a focused indexing review, not proof that every site URL has been crawled or that Google has selected the declared canonical.

The current [sitemap](https://azdast.ir/sitemap.xml) advertises six published products: `fajr-sort-1405`, `domsiah`, `neda-rice`, `fajr-unsorted`, `fajr-broken-rice`, and `domsiah-broken-rice`. The current [Fajr page](https://azdast.ir/rice/fajr-sort-1405) returned HTTP 200, `index, follow`, and a self-referencing canonical. No published Hashemi or Tarom Hashemi replacement was found in this public catalog.

## Reported 404 URLs

All ten supplied URLs returned HTTP 404 during the direct check. Responses did not declare a canonical and included `noindex`.

| Reported path | Finding and prepared behavior |
| --- | --- |
| `/rice/fajr` | A matching Fajr product is published at `/rice/fajr-sort-1405`. Migration 0018 records a targeted alias only when this replacement is published. The old URL then sends a permanent 308 redirect directly to the current product slug. |
| `/rice/demo-fajr` | The same targeted Fajr replacement applies. The sample slug is never added to the sitemap. |
| `/rice/hashemi` | No published equivalent currently exists. Keep the genuine 404 and remove internal links from archived passports to the hidden product. Publishing a real product or supplying a relevant replacement is a content decision; do not redirect to unrelated rice or the homepage. |
| `/rice/tarom-hashemi` | Same treatment as Hashemi. The retained lot passport is a different reference document, not a replacement sales page. |
| `/rice/demo-hashemi` | Retired sample URL with no published equivalent. A genuine 404 is intentional. |
| `/rice/demo-tarom-hashemi` | Retired sample URL with no published equivalent. A genuine 404 is intentional. |
| `/certificates/THM-1405-03-lab.pdf` | The seed referenced a PDF that was never included in the repository. The live THM passport linked to the missing file. Prepared source checks local file availability before exposing the link and preserves certificate metadata in the database for repair. A real report must be uploaded through certificate administration. |
| `/certificates/THM-1405-03-origin.pdf` | Same missing-document defect and correction. No replacement certificate is invented. The absent URL remains 404 until an actual file exists. |
| `/&` | Invalid URL, no source/internal link found. Retain HTTP 404; a homepage redirect would misrepresent a missing resource. |
| `/$` | Invalid URL, no source/internal link found. Retain HTTP 404. |

## Confirmed defects corrected in source

- **Slug edits discarded old product URLs.** A new `variety_slug_redirects` table and database trigger preserve previous slugs. Repeated renames resolve in one hop to the current published product. A different product cannot take a preserved slug. Unpublished and deleted targets never become public through an alias.
- **Sample passports were in the production sitemap.** `DEMO-` passports and `demo-` products are excluded from the sitemap and receive `noindex, follow`. Genuine archived/depleted passports remain available for traceability. Incoming passports receive `noindex` too.
- **Archived passports linked to hidden product pages.** Product links and structured breadcrumb entries are now emitted only for a published, undeleted variety.
- **Local certificate links could point to absent files.** Missing local files are suppressed from the public passport; database metadata remains intact. Seed certificate examples are private by default. Existing valid local documents remain linked. Remote URLs are not fetched during page rendering; their availability was not exhaustively checked.
- **Missing products could generate indexable metadata before the render reached the 404.** Product and passport metadata now resolve the not-found condition directly. Renamed products redirect before generating metadata.
- **Static sitemap dates implied changes on every generation.** Entries without a reliable modification date now omit `lastmod`; database product/lot timestamps are retained.

## Search Console exclusions that should remain

The notification did not include the affected URLs for the three exclusion categories, so their complete membership cannot be verified from the notification alone.

| Search Console reason | Observed example and interpretation |
| --- | --- |
| Alternate page with proper canonical tag | `/?grain=tarom` returned HTTP 200 with canonical `https://azdast.ir/`. These are filter views of the same catalog, so consolidation to the main catalog is deliberate. Public product pages use their own canonical URLs. Do not remove canonicals merely to clear this report. |
| Excluded by `noindex` tag | `/login` correctly returned `noindex`. Account, checkout, cart, order details and administrator pages intentionally carry `noindex` in source. Missing resources and retired sample pages should also remain excluded. |
| Blocked by robots.txt | Live robots rules block `/admin`, `/api/`, `/cart`, `/checkout`, `/account`, `/orders/`, and `/pay/`. Public rice, lot, guide and certificate-file paths are allowed. Private routes are not sitemap entries. These blocks are intentional; robots restrictions control crawling and are not authentication. |

## Validation and release follow-up

- TypeScript compilation passed after the SEO changes.
- Nineteen focused unit/render tests passed: redirect and not-found metadata behavior, demo/incoming indexing policy, local certificate availability, and storefront rendering.
- Twelve catalog PostgreSQL integration tests passed, including five new cases covering rename history/rename-back, hidden targets, alias ownership, demo sitemap exclusion and preservation of missing certificate records.
- Migration 0018 applied successfully to the disposable local test database. Final full-suite, production build and browser checks are recorded in the release audit.

After deployment, verify old Fajr URLs return a 308 to a 200 self-canonical product, check the rendered sitemap excludes sample/private URLs, verify archived passports have no hidden-product links, and upload genuine certificate files before enabling their public links. Submit the updated sitemap and use Search Console URL Inspection / Validate Fix for the corrected URLs. Google may continue listing intentional 404s and exclusions; recrawling and indexing are Google's decisions, not guaranteed outcomes of a source change.
