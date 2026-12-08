import { getSafeErrorMessage, isConnectionFailure } from './connectionStatus';

export function adminErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const status = (error as Error & { status?: unknown }).status;
  if (status === 401) {
    return "Your sign-in session may have expired. Sign in again with an authorized admin account, then retry.";
  }
  if (status === 403) {
    return "This account is not authorized to use this admin section.";
  }
  if (/^(401|unauthorized)$/i.test(error.message.trim()) || /request failed \(401\)/i.test(error.message)) {
    return "Your sign-in session may have expired. Sign in again with an authorized admin account, then retry.";
  }
  if (/^(403|forbidden)$/i.test(error.message.trim()) || /request failed \(403\)/i.test(error.message)) {
    return "This account is not authorized to use this admin section.";
  }
  if (isConnectionFailure(error)) {
    return "The connection is slow or unavailable. Check your Wi-Fi and try again.";
  }
  return getSafeErrorMessage(error, fallback);
}
