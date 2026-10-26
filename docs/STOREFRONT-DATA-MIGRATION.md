# Editable storefront configuration

`0015_storefront_configuration.sql` moves the shipping defaults that used to
exist only in runtime code into the same tables managed by the admin console.
It also fills missing packaging weights on existing active lots.

## What migration 0015 changes

- If `shipping_methods` has no rows at all, it inserts the existing five
  methods with their current names, descriptions and tariffs. If even one row
  exists, including an inactive or soft-deleted row, that table is preserved.
- It applies the same rule to `shipping_zones`, inserting the existing north,
  Tehran and rest-of-country rates only for a completely empty table.
- For a completely empty `packaging_options`, it persists the current standard
  350 g, 1 kg, 5 kg, 10 kg and 20 kg pack-creation defaults. Existing configured
  templates, fees, names and activation states are never overwritten.
- For every active, undeleted lot, each active, undeleted packaging template
  without a SKU receives one new SKU. Its price uses the lot's current rate and
  template's packaging fee, with the same integer-rial/10,000-rial rounding as
  the pricing module. Existing SKUs retain their IDs, prices, fees, barcodes and
  active/deleted state. A deliberately disabled/deleted SKU is not recreated.
- Coupon `usage_count` is recalculated as paid uses rather than checkout
  attempts. A linked order counts if it has `paid_at` or a legacy settled state
  (`paid`, `fulfilled`, `returned`). Unpaid, failed and cancelled attempts with
  no payment timestamp stop consuming the successful-use count. The migration
  does not invent payment timestamps or modify historical order totals.

The migration never creates sample products, farm provenance, certificates,
orders, customers, pickup addresses or stock quantities. It does not correct
conflicting marketing/farm records by guessing which value is true.

## Deployment and verification

Apply the new migration through the existing `pnpm db:migrate` step in
`deploy/deploy.sh`, using the production service's environment and an existing
database backup. Running the general development `db:seed` script on production
is unnecessary: it includes sample products and can overwrite catalog prices.

After deployment, check `/admin/console#/shipping_methods`,
`/admin/console#/shipping_zones`, `/admin/console#/packaging_options` and
`/admin/console#/skus`. Shipping tables now control checkout directly. An empty
active configuration remains empty; disabled methods no longer reappear as
runtime defaults. Method surcharges of zero are respected.

On a lot's **همگام‌سازی بسته‌بندی‌ها** action, `syncMissingLotSkus` performs the
same additive operation for newly added templates. It requires an active,
undeleted lot and runs within the authorized admin transaction and audit write.
Creating or enabling an active packaging definition also fills missing weights
on active lots automatically. The per-lot action can repeat that operation later.
Repeated synchronization has no effect on existing SKU rows. Changes to an
existing template's fee are a template edit; they do not silently reprice
previously configured packs or historical order lines.

The integration tests use transaction-local copies of the real PostgreSQL
tables. They run the migration twice, verify exact rounding, and verify that
manual prices, inactive/deleted records and archived lots remain unchanged.

## Editable guides and product badges

Migration `0016_default_editorial_content.sql` persists the exact existing
built-in guide articles and the three product-page fallback badges in
`guide_articles` and `product_badges`. Each table is populated only when it has
no rows at all. Existing custom articles, edits, unpublished rows and deleted
rows are preserved. This is intentionally different from rerunning sample seed
data: it adds no reviews, certificates, products or endorsements beyond the
previously displayed copy.

Public guide readers now use the database exclusively. An empty published set
remains empty; an unavailable database surfaces an error instead of displaying
static copy that the administrator cannot edit. A deleted or unpublished guide
does not reappear through a static slug fallback. Product badges follow the
same persisted configuration; their old JSX fallback has been removed.

The deployment does not run the development seed. Historical migration `0011`
now tolerates objects already introduced in `0009`/`0010`, so a fresh database
can run the complete migration chain as well as an existing installation.

Dispatch and confirmed receipt are separate admin actions. Confirm receipt to
start the ten-day return window; dispatch alone does not start it. Card-to-card
approval now completes the same stock and loyalty ledger as gateway payments.

`ALLOW_FAKE_PAYMENTS` is false by default. Enable it only for disposable local
or CI previews. Keep it false on the live shop; configure its actual gateway.
