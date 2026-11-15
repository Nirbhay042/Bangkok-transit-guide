import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export const SEARCH_CONSOLE_PROPERTY_URL = "https://bangkoktransitguide.replit.app/";
export const SEARCH_CONSOLE_REDIRECT_URI =
  "https://bangkoktransitguide.replit.app/api/admin/search-console/callback";
export const SEARCH_CONSOLE_STATE_TTL_MS = 10 * 60 * 1000;

type OAuthStatePayload = {
  userId: string;
  nonce: string;
  issuedAt: number;
};

export type EncryptedSecret = {
  version: 1;
  iv: string;
  tag: string;
  ciphertext: string;
};

function signingKey(secret: string): Buffer {
  if (secret.length < 32) {
    throw new Error("SESSION_SECRET must be configured before Search Console can be connected.");
  }
  return createHmac("sha256", secret)
    .update("bangkok-transit-guide:search-console:state:v1")
    .digest();
}

function encryptionKey(secret: string): Buffer {
  if (secret.length < 32) {
    throw new Error("SESSION_SECRET must be configured before Search Console tokens can be stored.");
  }
  return createHmac("sha256", secret)
    .update("bangkok-transit-guide:search-console:token-encryption:v1")
    .digest();
}

export function createSearchConsoleOAuthState(
  userId: string,
  secret: string,
  now = Date.now(),
): string {
  const payload: OAuthStatePayload = {
    userId,
    nonce: randomBytes(24).toString("base64url"),
    issuedAt: now,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", signingKey(secret))
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifySearchConsoleOAuthState(
  state: string,
  secret: string,
  now = Date.now(),
): OAuthStatePayload | null {
  const [encodedPayload, encodedSignature, extra] = state.split(".");
  if (!encodedPayload || !encodedSignature || extra !== undefined) return null;

  let receivedSignature: Buffer;
  try {
    receivedSignature = Buffer.from(encodedSignature, "base64url");
  } catch {
    return null;
  }
  const expectedSignature = createHmac("sha256", signingKey(secret))
    .update(encodedPayload)
    .digest();
  if (
    receivedSignature.length !== expectedSignature.length
    || !timingSafeEqual(receivedSignature, expectedSignature)
  ) return null;

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<OAuthStatePayload>;
    if (
      typeof payload.userId !== "string"
      || !payload.userId
      || typeof payload.nonce !== "string"
      || payload.nonce.length < 24
      || typeof payload.issuedAt !== "number"
      || payload.issuedAt > now + 60_000
      || now - payload.issuedAt > SEARCH_CONSOLE_STATE_TTL_MS
    ) return null;
    return payload as OAuthStatePayload;
  } catch {
    return null;
  }
}

export function encryptSearchConsoleSecret(
  plaintext: string,
  secret: string,
): EncryptedSecret {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return {
    version: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
  };
}

export function decryptSearchConsoleSecret(
  encrypted: EncryptedSecret,
  secret: string,
): string {
  if (encrypted.version !== 1) throw new Error("Unsupported encrypted Search Console token version.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(secret),
    Buffer.from(encrypted.iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function isExpectedSearchConsoleProperty(siteUrl: string): boolean {
  try {
    const url = new URL(siteUrl);
    return url.protocol === "https:"
      && url.hostname.toLowerCase() === "bangkoktransitguide.replit.app"
      && url.pathname === "/"
      && !url.search
      && !url.hash;
  } catch {
    return false;
  }
}

export function dateKeyDaysAgo(daysAgo: number, now = new Date()): string {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

export function summarizeSearchConsoleRows(
  rows: Array<{ keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }>,
) {
  const clicks = rows.reduce((total, row) => total + Math.max(0, Number(row.clicks ?? 0)), 0);
  const impressions = rows.reduce((total, row) => total + Math.max(0, Number(row.impressions ?? 0)), 0);
  const weightedPosition = rows.reduce(
    (total, row) => total + Math.max(0, Number(row.position ?? 0)) * Math.max(0, Number(row.impressions ?? 0)),
    0,
  );
  return {
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : 0,
    averagePosition: impressions ? weightedPosition / impressions : null,
  };
}
