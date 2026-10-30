import {
  createHmac,
  randomBytes,
  randomInt,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import {
  authChallengesTable,
  authRateLimitsTable,
  authSessionsTable,
  authUsersTable,
  db,
} from "@workspace/db";

export const AUTH_SESSION_COOKIE = "btg_session";
export const AUTH_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
export const RESET_CODE_TTL_MS = 15 * 60 * 1000;
export const MAX_CODE_ATTEMPTS = 5;
let nextRateLimitSweepAt = 0;

export type AuthUser = typeof authUsersTable.$inferSelect;

function getPepper(): string {
  const pepper = process.env.SESSION_SECRET;
  if (!pepper) throw new Error("SESSION_SECRET is required for authentication.");
  return pepper;
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function passwordLength(password: string): number {
  return [...password].length;
}

export function isPasswordLengthAllowed(password: unknown): password is string {
  if (typeof password !== "string") return false;
  const length = passwordLength(password);
  return length >= 8 && length <= 15;
}

export function hashOpaqueToken(value: string): string {
  return createHmac("sha256", getPepper()).update(value).digest("hex");
}

async function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, {
      N: 16_384,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await derivePassword(password, salt);
  return `scrypt$16384$8$1$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, n, r, p, saltHex, hashHex] = encoded.split("$");
  if (algorithm !== "scrypt" || n !== "16384" || r !== "8" || p !== "1") return false;
  if (!/^[a-f0-9]{32}$/i.test(saltHex ?? "") || !/^[a-f0-9]{128}$/i.test(hashHex ?? "")) {
    return false;
  }
  const expected = Buffer.from(hashHex, "hex");
  const actual = await derivePassword(password, Buffer.from(saltHex, "hex"));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createEmailCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function hashEmailCode(email: string, purpose: string, code: string): string {
  return createHmac("sha256", getPepper())
    .update(`email-code:${purpose}:${email}:${code}`)
    .digest("hex");
}

export async function issueEmailChallenge(
  userId: string,
  email: string,
  purpose: "verify_email" | "reset_password",
): Promise<string> {
  const now = new Date();
  const code = createEmailCode();
  await db
    .update(authChallengesTable)
    .set({ consumedAt: now })
    .where(and(
      eq(authChallengesTable.email, email),
      eq(authChallengesTable.purpose, purpose),
      isNull(authChallengesTable.consumedAt),
    ));
  await db.insert(authChallengesTable).values({
    userId,
    email,
    purpose,
    codeHash: hashEmailCode(email, purpose, code),
    expiresAt: new Date(now.getTime() + (purpose === "verify_email" ? EMAIL_CODE_TTL_MS : RESET_CODE_TTL_MS)),
  });
  return code;
}

export async function consumeEmailChallenge(
  email: string,
  purpose: "verify_email" | "reset_password",
  code: string,
): Promise<{ userId: string } | null> {
  return db.transaction(async (tx) => {
    const [challenge] = await tx
      .select()
      .from(authChallengesTable)
      .where(and(
        eq(authChallengesTable.email, email),
        eq(authChallengesTable.purpose, purpose),
        isNull(authChallengesTable.consumedAt),
      ))
      .orderBy(desc(authChallengesTable.createdAt))
      .limit(1)
      .for("update");
    if (!challenge || challenge.expiresAt.getTime() <= Date.now()) return null;

    const submittedHash = hashEmailCode(email, purpose, code);
    const valid = timingSafeEqual(
      Buffer.from(challenge.codeHash, "hex"),
      Buffer.from(submittedHash, "hex"),
    );
    if (!valid) {
      const nextAttempts = challenge.attemptCount + 1;
      await tx.update(authChallengesTable)
        .set({
          attemptCount: nextAttempts,
          ...(nextAttempts >= MAX_CODE_ATTEMPTS ? { consumedAt: new Date() } : {}),
        })
        .where(eq(authChallengesTable.id, challenge.id));
      return null;
    }

    await tx.update(authChallengesTable)
      .set({ consumedAt: new Date() })
      .where(eq(authChallengesTable.id, challenge.id));
    return { userId: challenge.userId };
  });
}

export async function createAuthSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(authSessionsTable).values({
    tokenHash: hashOpaqueToken(token),
    userId,
    expiresAt: new Date(Date.now() + AUTH_SESSION_TTL_MS),
  });
  return token;
}

export async function getSessionUser(token: string | undefined): Promise<AuthUser | null> {
  if (!token || token.length > 200) return null;
  const [row] = await db
    .select({ user: authUsersTable })
    .from(authSessionsTable)
    .innerJoin(authUsersTable, eq(authSessionsTable.userId, authUsersTable.id))
    .where(and(
      eq(authSessionsTable.tokenHash, hashOpaqueToken(token)),
      gt(authSessionsTable.expiresAt, new Date()),
      gt(authUsersTable.emailVerifiedAt, new Date(0)),
    ))
    .limit(1);
  return row?.user ?? null;
}

export async function deleteAuthSession(token: string | undefined): Promise<void> {
  if (!token || token.length > 200) return;
  await db.delete(authSessionsTable)
    .where(eq(authSessionsTable.tokenHash, hashOpaqueToken(token)));
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await db.delete(authSessionsTable).where(eq(authSessionsTable.userId, userId));
}

export async function takeRateLimit(
  scope: string,
  identity: string,
  maximum: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const now = new Date();
  if (now.getTime() >= nextRateLimitSweepAt) {
    nextRateLimitSweepAt = now.getTime() + 10 * 60 * 1000;
    void db.delete(authRateLimitsTable)
      .where(lt(authRateLimitsTable.windowEndsAt, new Date(now.getTime() - 24 * 60 * 60 * 1000)))
      .catch(() => undefined);
  }
  const windowEndsAt = new Date(now.getTime() + windowMs);
  const bucketKey = hashOpaqueToken(`rate-limit:${scope}:${identity}`);
  const [bucket] = await db
    .insert(authRateLimitsTable)
    .values({ bucketKey, hitCount: 1, windowEndsAt })
    .onConflictDoUpdate({
      target: authRateLimitsTable.bucketKey,
      set: {
        hitCount: sql`CASE WHEN ${authRateLimitsTable.windowEndsAt} <= ${now} THEN 1 ELSE ${authRateLimitsTable.hitCount} + 1 END`,
        windowEndsAt: sql`CASE WHEN ${authRateLimitsTable.windowEndsAt} <= ${now} THEN ${windowEndsAt} ELSE ${authRateLimitsTable.windowEndsAt} END`,
      },
    })
    .returning({
      hitCount: authRateLimitsTable.hitCount,
      windowEndsAt: authRateLimitsTable.windowEndsAt,
    });
  return {
    allowed: (bucket?.hitCount ?? maximum + 1) <= maximum,
    retryAfterSeconds: Math.max(1, Math.ceil(((bucket?.windowEndsAt.getTime() ?? Date.now()) - Date.now()) / 1000)),
  };
}
