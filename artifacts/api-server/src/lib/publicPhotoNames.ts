import { db, firebaseIdentityLinksTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import { getFirebaseAdminAuth } from "./firebaseAdmin";
import { createPublicNameCache } from "./publicNameCache";

function publicHandle(email?: string): string {
  const at = email?.lastIndexOf("@") ?? -1;
  return at > 0 ? email!.slice(0, at).trim() : "";
}

export const getPublicPhotoUsername = createPublicNameCache(async (userIds) => {
  const names = new Map<string, string>();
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
  return names;
});
