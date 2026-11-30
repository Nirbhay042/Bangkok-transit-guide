import { clerkClient } from "@clerk/express";
import { db, firebaseIdentityLinksTable } from "@workspace/db";
import { eq } from "drizzle-orm";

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

  let appUserId = identity.uid;
  const email = identity.email?.trim().toLowerCase();
  if (identity.emailVerified && email) {
    const { data: clerkUsers } = await clerkClient.users.getUserList({
      emailAddress: [email],
      limit: 2,
    });
    if (clerkUsers.length > 1) {
      throw new Error("More than one existing account matches this verified email.");
    }
    if (clerkUsers.length === 1) {
      appUserId = clerkUsers[0].id;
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
