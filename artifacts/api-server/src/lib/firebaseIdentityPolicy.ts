type FirebaseIdentityMatchInput = {
  firebaseUid: string;
  emailVerified: boolean;
  clerkUserIds: string[];
};

export function chooseFirebaseAppUserId({
  firebaseUid,
  emailVerified,
  clerkUserIds,
}: FirebaseIdentityMatchInput): string {
  if (!emailVerified) return firebaseUid;
  if (clerkUserIds.length > 1) {
    throw new Error("More than one existing account matches this verified email.");
  }
  return clerkUserIds[0] ?? firebaseUid;
}
