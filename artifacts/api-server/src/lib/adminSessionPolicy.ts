export function sessionRevocationBlock(input: {
  requestedUserId: string;
  ownerUserId: string;
  sessionId: string;
  currentSessionId: string | null | undefined;
  status: string;
}): { status: 404 | 409; error: string } | null {
  if (input.ownerUserId !== input.requestedUserId) {
    return { status: 404, error: "Session not found for this account." };
  }
  if (input.sessionId === input.currentSessionId) {
    return { status: 409, error: "Use your profile to sign out of your current administrator session." };
  }
  if (input.status !== "active") {
    return { status: 409, error: "This session is no longer active." };
  }
  return null;
}
