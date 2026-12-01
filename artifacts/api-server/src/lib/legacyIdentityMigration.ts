import {
  db,
  FIREBASE_LEGACY_IDENTITY_MIGRATION_MARKER,
  firebaseLegacyIdentityEmailsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { legacyIdentityEmailHash } from "./firebaseIdentityPolicy";

const CLERK_USERS_URL = "https://api.clerk.com/v1/users";
const PAGE_SIZE = 500;
const MAX_LEGACY_USERS = 50_000;
const INSERT_BATCH_SIZE = 500;

type LegacyEmail = {
  email_address?: unknown;
  id?: unknown;
};

type LegacyUser = {
  id?: unknown;
  primary_email_address_id?: unknown;
  email_addresses?: unknown;
};

type LegacyUserPage = LegacyUser[] | {
  data?: LegacyUser[];
  total_count?: number;
};

type SnapshotResult =
  | { status: "already_complete" }
  | { status: "completed"; mappedEmails: number; ambiguousEmails: number; usersRead: number };

function getPrimaryEmail(user: LegacyUser): string | null {
  if (!Array.isArray(user.email_addresses)) return null;
  const primary = user.email_addresses.find((entry): entry is LegacyEmail =>
    typeof entry === "object"
    && entry !== null
    && (entry as LegacyEmail).id === user.primary_email_address_id,
  );
  return typeof primary?.email_address === "string" && primary.email_address.includes("@")
    ? primary.email_address.trim().toLowerCase()
    : null;
}

async function getUsersPage(offset: number, secret: string): Promise<LegacyUser[]> {
  const url = new URL(CLERK_USERS_URL);
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("offset", String(offset));
  let lastError: unknown;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.status === 429 || response.status >= 500) {
        const retryAfter = Number(response.headers.get("retry-after"));
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 10_000)
          : 500 * (2 ** attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      if (!response.ok) {
        throw new Error(`Legacy account directory returned HTTP ${response.status}.`);
      }

      const payload = await response.json() as LegacyUserPage;
      return Array.isArray(payload) ? payload : payload.data ?? [];
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 500 * (2 ** attempt)));
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Legacy account directory could not be read.");
}

function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let offset = 0; offset < items.length; offset += size) {
    batches.push(items.slice(offset, offset + size));
  }
  return batches;
}

export async function snapshotLegacyClerkIdentityEmails(): Promise<SnapshotResult> {
  const [marker] = await db
    .select({ emailHash: firebaseLegacyIdentityEmailsTable.emailHash })
    .from(firebaseLegacyIdentityEmailsTable)
    .where(eq(
      firebaseLegacyIdentityEmailsTable.emailHash,
      FIREBASE_LEGACY_IDENTITY_MIGRATION_MARKER,
    ))
    .limit(1);
  if (marker) return { status: "already_complete" };

  const secret = process.env.CLERK_SECRET_KEY?.trim();
  const hashSecret = process.env.SESSION_SECRET?.trim();
  if (!secret || !hashSecret) {
    throw new Error("Legacy account mapping needs the existing identity key and session secret.");
  }

  const usersByEmailHash = new Map<string, Set<string>>();
  let usersRead = 0;
  for (let offset = 0; offset < MAX_LEGACY_USERS; offset += PAGE_SIZE) {
    const users = await getUsersPage(offset, secret);
    if (users.length === 0) break;

    for (const user of users) {
      if (typeof user.id !== "string" || !user.id) continue;
      usersRead += 1;
      if (usersRead > MAX_LEGACY_USERS) {
        throw new Error(`The legacy account directory exceeds the safe ${MAX_LEGACY_USERS} user limit.`);
      }
      const email = getPrimaryEmail(user);
      if (!email) continue;
      const emailHash = legacyIdentityEmailHash(email, hashSecret);
      const ids = usersByEmailHash.get(emailHash) ?? new Set<string>();
      ids.add(user.id);
      usersByEmailHash.set(emailHash, ids);
    }

    if (users.length < PAGE_SIZE) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const entries = [...usersByEmailHash].map(([emailHash, ids]) => {
    const isAmbiguous = ids.size !== 1;
    return {
      emailHash,
      appUserId: isAmbiguous ? null : [...ids][0],
      isAmbiguous,
      isMigrationComplete: false,
    };
  });

  for (const batch of chunk(entries, INSERT_BATCH_SIZE)) {
    if (!batch.length) continue;
    await db.insert(firebaseLegacyIdentityEmailsTable)
      .values(batch)
      .onConflictDoNothing({
        target: firebaseLegacyIdentityEmailsTable.emailHash,
      });
  }

  await db.insert(firebaseLegacyIdentityEmailsTable)
    .values({
      emailHash: FIREBASE_LEGACY_IDENTITY_MIGRATION_MARKER,
      appUserId: null,
      isAmbiguous: false,
      isMigrationComplete: true,
    })
    .onConflictDoNothing({
      target: firebaseLegacyIdentityEmailsTable.emailHash,
    });

  return {
    status: "completed",
    mappedEmails: entries.filter((entry) => !entry.isAmbiguous).length,
    ambiguousEmails: entries.filter((entry) => entry.isAmbiguous).length,
    usersRead,
  };
}
