/**
 * Catalog reads.
 *
 * The storefront's only door to the database. Pages call these; they never
 * import drizzle or a table directly, so the Variety/Lot/Sku shape can change
 * without touching a page component.
 *
 * Every query here filters to what is *publicly sellable* — published
 * varieties, active lots with free stock, active SKUs. A quarantined lot must
 * never reach a page by accident, so that filter lives here rather than in
 * each caller. The one deliberate exception is documented on getLotPassport.
 */
import { and, asc, desc, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "../../db/client";
import {
  lotCertificates,
  lotPriceHistory,
  lots,
  skus,
  varieties,
  varietySlugRedirects,
  homeGallery,
  productBadges,
  packagingOptions,
  pickupLocations,
  lotMedia,
  type Lot,
  type Sku,
  type Variety,
  type HomeGallery,
  type ProductBadge,
  type PackagingOption,
  type PickupLocation,
  type LotMedia,
} from "../../db/schema/index";
import { isCertificateFileAvailable } from "../certificates/availability";

/** Free stock: on hand minus what other carts are holding. */
const availableG = sql`${lots.quantityOnHandG} - ${lots.quantityReservedG}`;

const isSellableLot = and(eq(lots.status, "active"), isNull(lots.deletedAt), gt(availableG, 0));
const isPublishedVariety = and(eq(varieties.isPublished, true), isNull(varieties.deletedAt));

export interface VarietyCard {
  variety: Variety;
  /** Lowest rial-per-kg across the variety's sellable lots, or null if none. */
  fromPricePerKgRial: number | null;
  /** Starting price for the smallest sellable pack, or null if none. */
  minPackPriceRial: number | null;
  /** Highest price among sellable packs (used for installment eligibility display), or null if none. */
  maxPackPriceRial?: number | null | undefined;
  /** Available pack sizes in grams (e.g. [5000, 10000]). */
  availablePackSizesG: number[];
  /** Newest harvest year in stock — the freshness signal on the card. */
  latestHarvestYear: number | null;
  inStock: boolean;
}

/** Published varieties with a price-from and stock summary, for the index. */
export async function listVarietyCards(): Promise<VarietyCard[]> {
  const rows = await db
    .select({
      variety: varieties,
      fromPricePerKgRial: sql<string | null>`min(${lots.pricePerKgRial}) filter (where ${skus.id} is not null)`,
      minPackPriceRial: sql<string | null>`min(${skus.priceRial})`,
      maxPackPriceRial: sql<string | null>`max(${skus.priceRial})`,
      packSizesAgg: sql<string | null>`string_agg(distinct ${skus.packSizeG}::text, ',')`,
      latestHarvestYear: sql<string | null>`max(${lots.harvestYear})`,
      sellableSkus: sql<string>`count(distinct ${skus.id})`,
    })
    .from(varieties)
    .leftJoin(lots, and(eq(lots.varietyId, varieties.id), isSellableLot))
    .leftJoin(skus, and(eq(skus.lotId, lots.id), eq(skus.isActive, true), isNull(skus.deletedAt), lte(skus.packSizeG, availableG)))
    .where(isPublishedVariety)
    .groupBy(varieties.id)
    .orderBy(asc(varieties.sortOrder), asc(varieties.nameFa));

  return rows.map((row) => ({
    variety: row.variety,
    // Postgres returns bigint aggregates as strings; coerce at the boundary.
    fromPricePerKgRial: row.fromPricePerKgRial === null ? null : Number(row.fromPricePerKgRial),
    minPackPriceRial: row.minPackPriceRial === null ? null : Number(row.minPackPriceRial),
    maxPackPriceRial: row.maxPackPriceRial === null ? null : Number(row.maxPackPriceRial),
    availablePackSizesG: row.packSizesAgg
      ? row.packSizesAgg
          .split(",")
          .map(Number)
          .filter((n) => !isNaN(n) && n > 0)
          .sort((a, b) => a - b)
      : [],
    latestHarvestYear: row.latestHarvestYear === null ? null : Number(row.latestHarvestYear),
    inStock: Number(row.sellableSkus) > 0,
  }));
}

export interface LotWithSkus {
  lot: Lot;
  skus: Sku[];
}

export interface VarietyDetail {
  variety: Variety;
  /** Sellable lots, oldest harvest first — the order they will actually ship. */
  lots: LotWithSkus[];
}

/** A variety and everything its product page renders. */
export async function getVarietyBySlug(slug: string): Promise<VarietyDetail | null> {
  const variety = await db.query.varieties.findFirst({
    where: and(eq(varieties.slug, slug), isPublishedVariety),
  });
  if (!variety) return null;

  const sellableLots = await db
    .select()
    .from(lots)
    .where(and(eq(lots.varietyId, variety.id), isSellableLot))
    // FEFO order: what ships first is what we show first.
    .orderBy(asc(lots.harvestYear), asc(lots.code));

  if (sellableLots.length === 0) return { variety, lots: [] };

  const activeSkus = await db
    .select()
    .from(skus)
    .where(
      and(
        eq(skus.isActive, true),
        isNull(skus.deletedAt),
        inArray(
          skus.lotId,
          sellableLots.map((lot) => lot.id),
        ),
      ),
    )
    .orderBy(asc(skus.packSizeG));

  return {
    variety,
    lots: sellableLots
      .map((lot) => ({
        lot,
        skus: activeSkus.filter((sku) => sku.lotId === lot.id && sku.packSizeG <= lot.quantityOnHandG - lot.quantityReservedG),
      }))
      .filter(({ skus }) => skus.length > 0),
  };
}

/** A single hop to the product's current URL; hidden products stay hidden. */
export async function getVarietyRedirectSlug(slug: string): Promise<string | null> {
  const [target] = await db.select({ slug: varieties.slug }).from(varietySlugRedirects)
    .innerJoin(varieties, eq(varietySlugRedirects.varietyId, varieties.id))
    .where(and(eq(varietySlugRedirects.slug, slug), isPublishedVariety)).limit(1);
  return target && target.slug !== slug ? target.slug : null;
}

export interface LotPassport {
  lot: Lot;
  variety: Variety;
  skus: Sku[];
  certificates: (typeof lotCertificates.$inferSelect)[];
  priceHistory: (typeof lotPriceHistory.$inferSelect)[];
  media: LotMedia[];
}

/**
 * The traceability page behind the QR code printed on the bag.
 *
 * Deliberately NOT filtered by lot status. A customer holding a bag from a
 * depleted — or recalled — lot still has the right to read its passport; that
 * is the entire promise the QR code makes. Only the *sale* of a lot is gated
 * by status, and that gate is in the queries above.
 */
export async function getLotPassport(code: string): Promise<LotPassport | null> {
  const found = (
    await db
      .select({ lot: lots, variety: varieties })
      .from(lots)
      .innerJoin(varieties, eq(lots.varietyId, varieties.id))
      .where(eq(lots.code, code))
      .limit(1)
  )[0];
  if (!found) return null;

  const [lotSkus, certificates, priceHistory, media] = await Promise.all([
    db.select().from(skus).where(and(eq(skus.lotId, found.lot.id), eq(skus.isActive, true), isNull(skus.deletedAt))).orderBy(asc(skus.packSizeG)),
    db
      .select()
      .from(lotCertificates)
      .where(and(eq(lotCertificates.lotId, found.lot.id), eq(lotCertificates.isPublic, true)))
      .orderBy(desc(lotCertificates.issuedAt)),
    db
      .select()
      .from(lotPriceHistory)
      .where(eq(lotPriceHistory.lotId, found.lot.id))
      .orderBy(asc(lotPriceHistory.effectiveFrom)),
    db
      .select()
      .from(lotMedia)
      .where(and(eq(lotMedia.lotId, found.lot.id), isNull(lotMedia.deletedAt)))
      .orderBy(asc(lotMedia.sortOrder), asc(lotMedia.createdAt)),
  ]);

  // Keep unavailable document metadata in the admin/database. Do not publish
  // a download link until its local file actually exists; the seed never
  // included the PDFs named in its illustrative certificate records.
  const certificateAvailability = await Promise.all(certificates.map((certificate) => isCertificateFileAvailable(certificate.fileUrl)));
  return { lot: found.lot, variety: found.variety, skus: lotSkus,
    certificates: certificates.filter((_certificate, index) => certificateAvailability[index]), priceHistory, media };
}

/** Get published gallery items for the homepage (stories, milling, harvest). */
export async function getPublishedHomeGallery(): Promise<HomeGallery[]> {
  return await db
    .select()
    .from(homeGallery)
    .where(and(eq(homeGallery.isPublished, true), isNull(homeGallery.deletedAt)))
    .orderBy(asc(homeGallery.sortOrder), desc(homeGallery.createdAt));
}

/** Get active badges / margin guarantees for products and lot pages. */
export async function getActiveProductBadges(): Promise<ProductBadge[]> {
  return await db
    .select()
    .from(productBadges)
    .where(and(eq(productBadges.isActive, true), isNull(productBadges.deletedAt)))
    .orderBy(asc(productBadges.sortOrder), asc(productBadges.createdAt));
}

/** Get active packaging options and bag materials configured by admin. */
export async function getActivePackagingOptions(): Promise<PackagingOption[]> {
  return await db
    .select()
    .from(packagingOptions)
    .where(and(eq(packagingOptions.isActive, true), isNull(packagingOptions.deletedAt)))
    .orderBy(asc(packagingOptions.sortOrder), asc(packagingOptions.weightG));
}

/** Get active pickup locations for checkout. */
export async function getActivePickupLocations(): Promise<PickupLocation[]> {
  return await db
    .select()
    .from(pickupLocations)
    .where(and(eq(pickupLocations.isActive, true), isNull(pickupLocations.deletedAt)))
    .orderBy(asc(pickupLocations.sortOrder), asc(pickupLocations.createdAt));
}

/** Everything the sitemap lists. */
export async function listPublicRoutes(): Promise<{
  varieties: { slug: string; updatedAt: Date }[];
  lotCodes: { code: string; updatedAt: Date }[];
}> {
  const [varietyRows, lotRows] = await Promise.all([
    db
      .select({ slug: varieties.slug, updatedAt: varieties.updatedAt })
      .from(varieties)
      .where(and(isPublishedVariety, sql`${varieties.slug} !~* '^demo-'`)),
    // Every lot that has reached customers keeps a public passport forever;
    // only never-received lots are withheld.
    db
      .select({ code: lots.code, updatedAt: lots.updatedAt })
      .from(lots)
      .where(and(sql`${lots.status} <> 'incoming'`, sql`${lots.code} !~* '^demo-'`)),
  ]);
  return { varieties: varietyRows, lotCodes: lotRows };
}
