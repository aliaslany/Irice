CREATE TABLE "variety_slug_redirects" (
	"slug" varchar(64) PRIMARY KEY NOT NULL,
	"variety_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "variety_slug_redirects" ADD CONSTRAINT "variety_slug_redirects_variety_id_varieties_id_fk" FOREIGN KEY ("variety_id") REFERENCES "public"."varieties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "variety_slug_redirects_variety_idx" ON "variety_slug_redirects" USING btree ("variety_id");
--> statement-breakpoint
-- Keep every previous slug tied to the same product, even across repeated
-- renames. The public reader follows it directly to the current published
-- slug; it never redirects to an unpublished/deleted product.
CREATE OR REPLACE FUNCTION preserve_variety_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.slug IS NOT DISTINCT FROM NEW.slug THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM variety_slug_redirects WHERE slug = NEW.slug AND variety_id <> NEW.id) THEN
    RAISE EXCEPTION 'Product URL belongs to another product' USING ERRCODE = '23505', CONSTRAINT = 'varieties_slug_unique';
  END IF;
  DELETE FROM variety_slug_redirects WHERE slug = NEW.slug AND variety_id = NEW.id;
  IF TG_OP = 'UPDATE' AND OLD.slug IS DISTINCT FROM NEW.slug THEN
    INSERT INTO variety_slug_redirects (slug, variety_id) VALUES (OLD.slug, NEW.id)
      ON CONFLICT (slug) DO UPDATE SET variety_id = EXCLUDED.variety_id
      WHERE variety_slug_redirects.variety_id = EXCLUDED.variety_id;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER varieties_preserve_slug BEFORE INSERT OR UPDATE OF slug ON varieties
FOR EACH ROW EXECUTE FUNCTION preserve_variety_slug();
--> statement-breakpoint
-- Only the matching Fajr product has a confirmed public replacement. Leave
-- Hashemi/Tarom URLs missing while those products are intentionally unpublished.
INSERT INTO variety_slug_redirects (slug, variety_id)
SELECT legacy.slug, target.id
FROM varieties target
CROSS JOIN (VALUES ('fajr'), ('demo-fajr')) AS legacy(slug)
WHERE target.slug = 'fajr-sort-1405' AND target.is_published = true AND target.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM varieties current WHERE current.slug = legacy.slug AND current.is_published = true AND current.deleted_at IS NULL)
ON CONFLICT (slug) DO NOTHING;
