import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import {
  assertDatabaseIdentity,
  resolveDatabaseConnectionConfig,
} from "./environment";

const { Pool } = pg;
const databaseConfig = resolveDatabaseConnectionConfig();
export const databaseEnvironment = databaseConfig.environment;
export const pool = new Pool({ connectionString: databaseConfig.connectionString });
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
