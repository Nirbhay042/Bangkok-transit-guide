import type { UserRecord } from "firebase-admin/auth";
import { getFirebaseAdminAuth } from "./firebaseAdmin";
import { createSnapshot } from "./asyncReads";

const USER_PAGE_SIZE = 1000;
const MAX_USERS = 50_000;

export function usesFirebaseAuth(): boolean {
  return process.env.AUTH_PROVIDER === "firebase";
}

export function firebaseUserDate(value: string | undefined): number | null {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function firebaseUserSummary(user: UserRecord) {
  const email = user.email ?? null;
  const name = user.displayName?.trim() || "Traveler";
  const [firstName = "", ...lastNameParts] = name === "Traveler" ? [] : name.split(/\s+/);
  return {
    id: user.uid,
    email,
    name,
    firstName,
    lastName: lastNameParts.join(" "),
    username: email?.split("@", 1)[0] ?? null,
    createdAt: firebaseUserDate(user.metadata.creationTime) ?? 0,
    lastSignInAt: firebaseUserDate(user.metadata.lastSignInTime),
    banned: user.disabled,
    locked: false,
    emailVerified: user.emailVerified,
  };
}

async function fetchFirebaseUsers(): Promise<UserRecord[]> {
  const auth = getFirebaseAdminAuth();
  const users: UserRecord[] = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(USER_PAGE_SIZE, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
    if (users.length > MAX_USERS && pageToken) {
      throw new Error(`Firebase user directory exceeds the safe ${MAX_USERS} account limit.`);
    }
  } while (pageToken);
  return users;
}

// Shared only by admin reporting endpoints. Return an array copy because callers sort it.
const directory = createSnapshot(fetchFirebaseUsers, 60_000);
export const invalidateFirebaseUserSnapshot = () => directory.invalidate();
export async function listFirebaseUsers(): Promise<UserRecord[]> {
  return [...await directory.get()];
}
