export function adminErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const status = (error as Error & { status?: unknown }).status;
  if (status === 401) {
    return "Your sign-in session may have expired. Sign in again with an authorized admin account, then retry.";
  }
  if (status === 403) {
    return "This account is not authorized to use this admin section.";
  }

  const message = error.message.trim();
  if (!message) return fallback;

  if (/^(401|unauthorized)$/i.test(message) || /request failed \(401\)/i.test(message)) {
    return "Your sign-in session may have expired. Sign in again with an authorized admin account, then retry.";
  }
  if (/^(403|forbidden)$/i.test(message)
    || /request failed \(403\)/i.test(message)
    || /admin(?:istrator)? access required/i.test(message)) {
    return "This account is not authorized to use this admin section.";
  }
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) {
    return "The admin service could not be reached. Check the connection and try again.";
  }

  return message.length > 240 ? `${message.slice(0, 237)}…` : message;
}
