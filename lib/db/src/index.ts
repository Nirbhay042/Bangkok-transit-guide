import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import {
  assertDatabaseIdentity,
  resolveDatabaseConnectionConfig,
} from "./environment";

const { Pool } = pg;
const databaseConfig = resolveDatabaseConnectionConfig();
const rawPoolMax = process.env.PG_POOL_MAX;
const poolMax = rawPoolMax === undefined ? 10 : Number(rawPoolMax);
if (!Number.isSafeInteger(poolMax) || poolMax < 1 || poolMax > 100) {
  throw new Error("PG_POOL_MAX must be an integer between 1 and 100.");
}
export const databaseEnvironment = databaseConfig.environment;
export const pool = new Pool({
  connectionString: databaseConfig.connectionString,
  max: poolMax,
});
export const db = drizzle(pool, { schema });

export async function validateDatabaseConnection(): Promise<{
  environment: string;
}> {
  const result = await pool.query<{ database_name: string }>(
    "SELECT current_database() AS database_name",
  );
  const actualDatabaseName = result.rows[0]?.database_name;
  if (!actualDatabaseName) {
    throw new Error("Database identity validation returned no database name.");
  }
  assertDatabaseIdentity(actualDatabaseName, databaseConfig);
  return { environment: databaseConfig.environment };
}

export * from "./schema";
export { systemErrorEventsTable } from "./schema/systemErrorEvents";
export { adminAuditEventsTable } from "./schema/adminAuditEvents";
