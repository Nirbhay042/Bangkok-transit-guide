export type DatabaseEnvironment = "development" | "staging" | "production";

export interface DatabaseConnectionConfig {
  connectionString: string;
  environment: DatabaseEnvironment;
  expectedDatabaseName?: string;
  forbiddenDatabaseName?: string;
}

function requiredValue(
  env: NodeJS.ProcessEnv,
  key: string,
): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`${key} must be configured for this environment.`);
  }
  return value;
}

function databaseNameFromUrl(connectionString: string): string {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error("The configured PostgreSQL connection URL is invalid.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("The configured database URL must use PostgreSQL.");
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  if (!databaseName) {
    throw new Error("The PostgreSQL URL must include a database name.");
  }
  return databaseName;
}

function parseNeonUrl(connectionString: string, variableName: string): URL {
  const parsed = new URL(connectionString);
  databaseNameFromUrl(connectionString);
  if (!parsed.hostname.toLowerCase().endsWith(".neon.tech")) {
    throw new Error(`${variableName} must point to a Neon PostgreSQL endpoint.`);
  }
  return parsed;
}

function normalizedNeonHost(hostname: string): string {
  return hostname.toLowerCase().replace(/-pooler(?=\.|$)/, "");
}

export function resolveDatabaseConnectionConfig(
  env: NodeJS.ProcessEnv = process.env,
): DatabaseConnectionConfig {
  const requestedEnvironment = env.APP_ENV?.trim();
  if (
    requestedEnvironment &&
    requestedEnvironment !== "development" &&
    requestedEnvironment !== "staging" &&
    requestedEnvironment !== "production"
  ) {
    throw new Error("APP_ENV must be development, staging, or production.");
  }

  const environment: DatabaseEnvironment =
    requestedEnvironment === "staging"
      ? "staging"
      : requestedEnvironment === "production"
        || env.NODE_ENV === "production"
        ? "production"
        : "development";

  if (environment === "staging") {
    const connectionString = requiredValue(env, "STAGING_DATABASE_URL");
    const expectedDatabaseName = requiredValue(env, "STAGING_DATABASE_NAME");
    const forbiddenDatabaseName = requiredValue(env, "PRODUCTION_DATABASE_NAME");

    if (expectedDatabaseName === forbiddenDatabaseName) {
      throw new Error("Staging and production database names must be different.");
    }
    if (databaseNameFromUrl(connectionString) !== expectedDatabaseName) {
      throw new Error(
        "STAGING_DATABASE_URL must point to STAGING_DATABASE_NAME.",
      );
    }

    return {
      connectionString,
      environment,
      expectedDatabaseName,
      forbiddenDatabaseName,
    };
  }

  if (environment === "development") {
    const connectionString = requiredValue(env, "NEON_DEVELOPMENT_DATABASE_URL");
    const developmentUrl = parseNeonUrl(
      connectionString,
      "NEON_DEVELOPMENT_DATABASE_URL",
    );
    const productionConnectionString = env.NEON_PRODUCTION_DATABASE_URL?.trim();
    if (productionConnectionString) {
      const productionUrl = parseNeonUrl(
        productionConnectionString,
        "NEON_PRODUCTION_DATABASE_URL",
      );
      if (
        normalizedNeonHost(developmentUrl.hostname) ===
        normalizedNeonHost(productionUrl.hostname)
      ) {
        throw new Error(
          "Development and production must use different Neon projects.",
        );
      }
    }

    return {
      connectionString,
      environment,
      expectedDatabaseName: databaseNameFromUrl(connectionString),
    };
  }

  if (environment === "production") {
    const connectionString = requiredValue(env, "NEON_PRODUCTION_DATABASE_URL");
    parseNeonUrl(connectionString, "NEON_PRODUCTION_DATABASE_URL");
    return { connectionString, environment };
  }

  throw new Error("Unsupported database environment.");
}

export function assertDatabaseIdentity(
  actualDatabaseName: string,
  config: DatabaseConnectionConfig,
): void {
  if (
    config.expectedDatabaseName &&
    actualDatabaseName !== config.expectedDatabaseName
  ) {
    throw new Error(
      `Refusing to start: the connected database does not match the configured ${config.environment} database.`,
    );
  }
  if (
    config.forbiddenDatabaseName &&
    actualDatabaseName === config.forbiddenDatabaseName
  ) {
    throw new Error(
      "Refusing to start: the connected database does not match the isolated staging database.",
    );
  }
}
