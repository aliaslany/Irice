/**
 * Idempotent deploy-time release step to ensure the 10 new guide articles exist
 * in PostgreSQL without overwriting any admin edits or soft-deletions.
 */
import { ensureNewGuides } from "../src/modules/help/ensure-new-guides";

async function main() {
  const { insertedSlugs } = await ensureNewGuides();
  console.log(`ensure-new-guides: inserted ${insertedSlugs.length} missing guide(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Failed to ensure new guides:", error);
    process.exit(1);
  });
