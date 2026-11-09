import assert from "node:assert/strict";
import test from "node:test";

const {
  assertDatabaseIdentity,
  resolveDatabaseConnectionConfig,
} = await import("../../../lib/db/src/environment.ts");

const productionUrl =
  "postgresql://user:pass@prod.example:5432/bangkok_prod?sslmode=require";

test("keeps the existing DATABASE_URL flow in development and production", () => {
  assert.equal(
    resolveDatabaseConnectionConfig({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/bangkok_dev",
    }).environment,
    "development",
  );
  assert.equal(
    resolveDatabaseConnectionConfig({
      APP_ENV: "production",
      NODE_ENV: "production",
      DATABASE_URL: productionUrl,
    }).connectionString,
    productionUrl,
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
