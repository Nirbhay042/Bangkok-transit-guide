export const SIGNUP_CONSENT_SESSION_KEY = "bangkok-guide-signup-legal-v1";
export const AUTH_REDIRECT_SESSION_KEY = "bangkok-guide-auth-redirect-v1";

export function hasSignupConsent(): boolean {
  try {
    return window.sessionStorage.getItem(SIGNUP_CONSENT_SESSION_KEY) === "accepted";
  } catch {
    return false;
  }
}

export function storeSignupConsent(): void {
  try {
    window.sessionStorage.setItem(SIGNUP_CONSENT_SESSION_KEY, "accepted");
  } catch {
    // The signup form remains usable when browser storage is unavailable.
  }
}

export function clearSignupConsent(): void {
  try {
    window.sessionStorage.removeItem(SIGNUP_CONSENT_SESSION_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}

export function storeAuthRedirect(path: string): void {
  try {
    window.sessionStorage.setItem(AUTH_REDIRECT_SESSION_KEY, path);
  } catch {
    // The callback falls back to the public homepage when storage is unavailable.
  }
}

export function readAuthRedirect(): string | null {
  try {
    const path = window.sessionStorage.getItem(AUTH_REDIRECT_SESSION_KEY);
    if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
    const url = new URL(path, window.location.origin);
    return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch {
    return null;
  }
}

export function clearAuthRedirect(): void {
  try {
    window.sessionStorage.removeItem(AUTH_REDIRECT_SESSION_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}
