import assert from "node:assert/strict";
import test from "node:test";

const {
  assertDatabaseIdentity,
  resolveDatabaseConnectionConfig,
} = await import("../../../lib/db/src/environment.ts");

const productionUrl =
  "postgresql://user:pass@ep-production.c-2.us-east-2.aws.neon.tech/neondb?sslmode=require";

test("development requires a separate Neon URL and validates its identity", () => {
  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        NODE_ENV: "development",
        DATABASE_URL: "postgresql://user:pass@localhost:5432/bangkok_dev",
      }),
    /NEON_DEVELOPMENT_DATABASE_URL must be configured/,
  );

  const developmentUrl =
    "postgresql://user:pass@ep-development.c-2.us-east-2.aws.neon.tech/neondb?sslmode=require";
  const config = resolveDatabaseConnectionConfig({
    APP_ENV: "development",
    NODE_ENV: "development",
    DATABASE_URL: "postgresql://user:pass@localhost:5432/bangkok_dev",
    NEON_DEVELOPMENT_DATABASE_URL: developmentUrl,
    NEON_PRODUCTION_DATABASE_URL: productionUrl,
  });

  assert.equal(config.environment, "development");
  assert.equal(config.connectionString, developmentUrl);
  assert.doesNotThrow(() => assertDatabaseIdentity("neondb", config));
  assert.throws(
    () => assertDatabaseIdentity("unexpected", config),
    /does not match the configured development database/,
  );

  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        NODE_ENV: "development",
        NEON_DEVELOPMENT_DATABASE_URL:
          "postgresql://user:pass@ep-production-pooler.c-2.us-east-2.aws.neon.tech/neondb",
        NEON_PRODUCTION_DATABASE_URL: productionUrl,
      }),
    /different Neon projects/,
  );
  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        NODE_ENV: "development",
        NEON_DEVELOPMENT_DATABASE_URL:
          "postgresql://user:pass@db.example.com:5432/neondb",
      }),
    /must point to a Neon PostgreSQL endpoint/,
  );

  assert.equal(
    resolveDatabaseConnectionConfig({
      APP_ENV: "development",
      NODE_ENV: "production",
      NEON_PRODUCTION_DATABASE_URL: productionUrl,
    }).environment,
    "production",
  );
});

test("production requires the Neon URL and never falls back to DATABASE_URL", () => {
  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        APP_ENV: "production",
        NODE_ENV: "production",
        DATABASE_URL: productionUrl,
      }),
    /NEON_PRODUCTION_DATABASE_URL must be configured/,
  );

  const neonProductionUrl =
    "postgresql://user:pass@ep-example-pooler.c-2.us-east-2.aws.neon.tech/neondb?sslmode=require";

  assert.equal(
    resolveDatabaseConnectionConfig({
      APP_ENV: "production",
      NODE_ENV: "production",
      DATABASE_URL: productionUrl,
      NEON_PRODUCTION_DATABASE_URL: neonProductionUrl,
    }).connectionString,
    neonProductionUrl,
  );

  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        APP_ENV: "production",
        NODE_ENV: "production",
        DATABASE_URL: productionUrl,
        NEON_PRODUCTION_DATABASE_URL: "postgresql://user:pass@db.example.com:5432/neondb",
      }),
    /must point to a Neon PostgreSQL endpoint/,
  );
});

test("staging refuses to fall back to the generic production database URL", () => {
  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        APP_ENV: "staging",
        NODE_ENV: "production",
        DATABASE_URL: productionUrl,
        STAGING_DATABASE_NAME: "bangkok_stage",
        PRODUCTION_DATABASE_NAME: "bangkok_prod",
      NEON_PRODUCTION_DATABASE_URL:
        "postgresql://user:pass@ep-example.neon.tech/neondb",
      }),
    /STAGING_DATABASE_URL must be configured/,
  );
});

test("staging requires a distinct database name and matching URL", () => {
  const config = resolveDatabaseConnectionConfig({
    APP_ENV: "staging",
    NODE_ENV: "production",
    DATABASE_URL: productionUrl,
    STAGING_DATABASE_URL:
      "postgresql://user:pass@stage.example:5432/bangkok_stage?sslmode=require",
    STAGING_DATABASE_NAME: "bangkok_stage",
    PRODUCTION_DATABASE_NAME: "bangkok_prod",
  });

  assert.equal(config.environment, "staging");
  assert.equal(config.connectionString.includes("prod.example"), false);
  assert.doesNotThrow(() => assertDatabaseIdentity("bangkok_stage", config));
  assert.throws(
    () => assertDatabaseIdentity("bangkok_prod", config),
    /Refusing to start/,
  );
});

test("staging rejects production identity or an incorrect staging URL database", () => {
  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        APP_ENV: "staging",
        STAGING_DATABASE_URL:
          "postgresql://user:pass@stage.example:5432/bangkok_prod",
        STAGING_DATABASE_NAME: "bangkok_stage",
        PRODUCTION_DATABASE_NAME: "bangkok_prod",
      }),
    /must point to STAGING_DATABASE_NAME/,
  );

  assert.throws(
    () =>
      resolveDatabaseConnectionConfig({
        APP_ENV: "staging",
        STAGING_DATABASE_URL:
          "postgresql://user:pass@stage.example:5432/bangkok_prod",
        STAGING_DATABASE_NAME: "bangkok_prod",
        PRODUCTION_DATABASE_NAME: "bangkok_prod",
      }),
    /must be different/,
  );
});
