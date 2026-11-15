export type UserDeletionBlock = {
  status: 400 | 409;
  error: string;
};

export function getUserDeletionBlock(input: {
  actorUserId: string;
  targetUserId: string;
  targetEmail: string | null;
  confirmation: string;
  targetIsAdmin: boolean;
}): UserDeletionBlock | null {
  if (input.actorUserId === input.targetUserId) {
    return { status: 409, error: "Administrators cannot delete their own account here." };
  }
  if (input.targetIsAdmin) {
    return { status: 409, error: "Administrator accounts cannot be deleted from this panel." };
  }
  const email = input.targetEmail?.trim().toLowerCase() ?? "";
  if (!email || input.confirmation.trim().toLowerCase() !== email) {
    return { status: 400, error: "Type the account's full email address to confirm deletion." };
  }
  return null;
}
