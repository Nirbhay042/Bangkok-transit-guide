import {
  db,
  FIREBASE_LEGACY_IDENTITY_MIGRATION_MARKER,
  firebaseIdentityLinksTable,
  firebaseLegacyIdentityEmailsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { legacyIdentityEmailHash } from "./firebaseIdentityPolicy";

type FirebaseIdentity = {
  uid: string;
  email: string | null;
  emailVerified: boolean;
};

export async function resolveFirebaseAppUserId(
  identity: FirebaseIdentity,
): Promise<string> {
  const [existingLink] = await db
    .select({ appUserId: firebaseIdentityLinksTable.appUserId })
    .from(firebaseIdentityLinksTable)
    .where(eq(firebaseIdentityLinksTable.firebaseUid, identity.uid))
    .limit(1);
  if (existingLink) return existingLink.appUserId;

  const email = identity.email?.trim().toLowerCase();
  let appUserId = identity.uid;
  if (identity.emailVerified && email) {
    const hashSecret = process.env.SESSION_SECRET?.trim();
    if (!hashSecret) {
      throw new Error("SESSION_SECRET is required to link a Firebase account.");
    }
    const emailHash = legacyIdentityEmailHash(email, hashSecret);
    const [legacyLink] = await db
      .select({
        appUserId: firebaseLegacyIdentityEmailsTable.appUserId,
        isAmbiguous: firebaseLegacyIdentityEmailsTable.isAmbiguous,
      })
      .from(firebaseLegacyIdentityEmailsTable)
      .where(eq(firebaseLegacyIdentityEmailsTable.emailHash, emailHash))
      .limit(1);
    if (legacyLink?.isAmbiguous) {
      throw new Error("This verified email matches multiple existing app accounts.");
    }
    if (legacyLink?.appUserId) {
      appUserId = legacyLink.appUserId;
    } else {
      const [snapshot] = await db
        .select({ emailHash: firebaseLegacyIdentityEmailsTable.emailHash })
        .from(firebaseLegacyIdentityEmailsTable)
        .where(eq(
          firebaseLegacyIdentityEmailsTable.emailHash,
          FIREBASE_LEGACY_IDENTITY_MIGRATION_MARKER,
        ))
        .limit(1);
      if (!snapshot) {
        throw new Error("Existing account mapping must finish before Firebase sign-in can continue.");
      }
    }
  }

  await db
    .insert(firebaseIdentityLinksTable)
    .values({ firebaseUid: identity.uid, appUserId })
    .onConflictDoNothing({
      target: firebaseIdentityLinksTable.firebaseUid,
    });

  const [resolvedLink] = await db
    .select({ appUserId: firebaseIdentityLinksTable.appUserId })
    .from(firebaseIdentityLinksTable)
    .where(eq(firebaseIdentityLinksTable.firebaseUid, identity.uid))
    .limit(1);
  if (!resolvedLink) {
    throw new Error("Firebase identity could not be linked to an app account.");
  }
  return resolvedLink.appUserId;
}

export async function getFirebaseUidForAppUser(
  appUserId: string,
): Promise<string | null> {
  const [link] = await db
    .select({ firebaseUid: firebaseIdentityLinksTable.firebaseUid })
    .from(firebaseIdentityLinksTable)
    .where(eq(firebaseIdentityLinksTable.appUserId, appUserId))
    .limit(1);
  return link?.firebaseUid ?? null;
}
