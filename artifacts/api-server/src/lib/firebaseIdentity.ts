import { clerkClient } from "@clerk/express";
import { db, firebaseIdentityLinksTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { chooseFirebaseAppUserId } from "./firebaseIdentityPolicy";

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
  let clerkUserIds: string[] = [];
  if (identity.emailVerified && email) {
    const { data: clerkUsers } = await clerkClient.users.getUserList({
      emailAddress: [email],
      limit: 2,
    });
    clerkUserIds = clerkUsers.map((user) => user.id);
  }
  const appUserId = chooseFirebaseAppUserId({
    firebaseUid: identity.uid,
    emailVerified: identity.emailVerified,
    clerkUserIds,
  });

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
