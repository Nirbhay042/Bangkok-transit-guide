import app from "./app";
import { logger } from "./lib/logger";
import { validateDatabaseConnection } from "@workspace/db";
import { startRetentionMaintenance } from "./lib/siteAnalyticsRetention";
import { snapshotLegacyClerkIdentityEmails } from "./lib/legacyIdentityMigration";
import { startR2StorageMonitoring } from "./lib/r2StorageMonitoring";
import { startApiMonitoring } from "./lib/apiMonitoring";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function startServer(): Promise<void> {
  const database = await validateDatabaseConnection();
  let identitySnapshot:
    | Awaited<ReturnType<typeof snapshotLegacyClerkIdentityEmails>>
    | { status: "pending" };
  try {
    identitySnapshot = await snapshotLegacyClerkIdentityEmails();
  } catch (error) {
    identitySnapshot = { status: "pending" };
    logger.error(
      { err: error },
      "Legacy account mapping is incomplete; Firebase account data access will remain blocked until the snapshot succeeds",
    );
  }
  logger.info(
    { environment: database.environment, identitySnapshot },
    "Database connection and environment validated",
  );

  app.listen(port, () => {
    startApiMonitoring();
    startRetentionMaintenance();
    startR2StorageMonitoring();
    logger.info({ port }, "Server listening");
  });
}

void startServer().catch((error: unknown) => {
  logger.fatal({ err: error }, "Startup validation failed");
  process.exit(1);
});
