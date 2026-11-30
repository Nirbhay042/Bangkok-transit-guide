import { clerkClient } from "@clerk/express";
import { db, firebaseIdentityLinksTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import { getFirebaseAdminAuth } from "./firebaseAdmin";
import { usesFirebaseAuth } from "./firebaseAdminUsers";
import { createPublicNameCache } from "./publicNameCache";

function publicHandle(email?: string): string {
  const at = email?.lastIndexOf("@") ?? -1;
  return at > 0 ? email!.slice(0, at).trim() : "";
}

export const getPublicPhotoUsername = createPublicNameCache(async (userIds) => {
  const names = new Map<string, string>();
  if (usesFirebaseAuth()) {
    const links = await db.select({
      userId: firebaseIdentityLinksTable.appUserId,
      firebaseUid: firebaseIdentityLinksTable.firebaseUid,
    }).from(firebaseIdentityLinksTable).where(inArray(firebaseIdentityLinksTable.appUserId, userIds));
    const uidByUser = new Map(links.map((link) => [link.userId, link.firebaseUid]));
    const uids = [...new Set(userIds.map((id) => uidByUser.get(id) ?? id))];
    const result = await getFirebaseAdminAuth().getUsers(uids.map((uid) => ({ uid })));
    const byUid = new Map(result.users.map((user) => [user.uid, publicHandle(user.email)]));
    for (const id of userIds) {
      const name = byUid.get(uidByUser.get(id) ?? id);
      if (name) names.set(id, name);
    }
  } else {
    const result = await clerkClient.users.getUserList({ userId: userIds, limit: userIds.length });
    for (const user of result.data) {
      const name = publicHandle(user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId)?.emailAddress);
      if (name) names.set(user.id, name);
    }
  }
  return names;
});
