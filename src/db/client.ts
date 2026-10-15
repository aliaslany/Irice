import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { loadEnv } from "../globals/config";
import * as schema from "./schema/index";

/**
 * One connection pool per process. `max: 10` is a starting point for a single
 * app instance; checkout holds row locks on lots, so the pool wants to stay
 * small enough that contention surfaces as queueing rather than lock storms.
 */
const env = loadEnv();

declare global {
  // eslint-disable-next-line no-var
  var __irice_pg_client: ReturnType<typeof postgres> | undefined;
}

const queryClient =
  globalThis.__irice_pg_client ??
  postgres(env.DATABASE_URL, {
    max: process.env.NODE_ENV === "production" ? 10 : 5,
    idle_timeout: 15, // Automatically drop idle connections after 15 seconds
    connect_timeout: 10,
    // Transform undefined to null rather than throwing on optional inserts.
    transform: { undefined: null },
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__irice_pg_client = queryClient;
}

export const db = drizzle(queryClient, { schema });
export type Database = typeof db;
/** The type `db.transaction(async (tx) => ...)` hands its callback. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export { schema, queryClient };

