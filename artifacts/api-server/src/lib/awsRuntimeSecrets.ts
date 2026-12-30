import {
  GetSecretValueCommand,
  SecretsManagerClient,
} from "@aws-sdk/client-secrets-manager";

const secretsClient = new SecretsManagerClient({});

export async function loadAwsRuntimeSecrets(): Promise<void> {
  const secretArn = process.env.APP_SECRETS_ARN?.trim();
  if (!secretArn) {
    throw new Error("APP_SECRETS_ARN is required for the AWS runtime.");
  }

  const secret = await secretsClient.send(
    new GetSecretValueCommand({ SecretId: secretArn }),
  );
  if (!secret.SecretString) {
    throw new Error("The AWS runtime secret must contain a JSON string.");
  }

  let entries: unknown;
  try {
    entries = JSON.parse(secret.SecretString);
  } catch {
    throw new Error("The AWS runtime secret is not valid JSON.");
  }
  if (typeof entries !== "object" || entries === null || Array.isArray(entries)) {
    throw new Error("The AWS runtime secret must be a JSON object.");
  }

  const protectedKeys = new Set([
    "APP_SECRETS_ARN",
    "API_ONLY_MODE",
    "NODE_ENV",
    "PG_POOL_MAX",
    "PORT",
    "WEB_ASSET_DIR",
  ]);
  for (const [key, value] of Object.entries(entries)) {
    if (
      !/^[A-Z][A-Z0-9_]{0,127}$/.test(key)
      || key.startsWith("AWS_")
      || key.startsWith("LAMBDA_")
      || key.startsWith("VITE_")
      || protectedKeys.has(key)
      || typeof value !== "string"
    ) {
      continue;
    }
    process.env[key] = value;
  }

  process.env.NODE_ENV = "production";
  process.env.APP_ENV ??= "production";
  process.env.PG_POOL_MAX = "1";
  delete process.env.WEB_ASSET_DIR;
}
