/** Scheduled local housekeeping; no gateway or SMS requests are made. */
import { db, queryClient } from "../src/db/client";
import { expireStaleHolds } from "../src/modules/checkout/checkout";

try {
  await db.transaction(async (tx) => {
    await expireStaleHolds(tx);
  });
  console.log("Expired order reservation cleanup completed.");
} catch {
  // Database errors can contain SQL, account details or connection strings.
  // Keep the scheduler journal safe; the nonzero status signals failed health.
  console.error("Expired order reservation cleanup failed; check database and service health.");
  process.exitCode = 1;
} finally {
  await queryClient.end({ timeout: 5 });
}
