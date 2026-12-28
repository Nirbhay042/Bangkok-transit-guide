import { signOut, type Auth, type User } from "firebase/auth";

export const INACTIVITY_TIMEOUT_DAYS = 7;

const INACTIVITY_TIMEOUT_MS = INACTIVITY_TIMEOUT_DAYS * 24 * 60 * 60 * 1000;
const ACTIVITY_STORAGE_INTERVAL_MS = 60 * 1000;
const EXPIRATION_CHECK_INTERVAL_MS = 60 * 1000;

function idleTimestampKey(auth: Auth, uid: string) {
  return `btg:last-active:${auth.app.options.projectId ?? "firebase"}:${auth.name}:${uid}`;
}

export function enforceIdleSignOut(auth: Auth, user: User) {
  if (!user.emailVerified || typeof window === "undefined") return () => undefined;

  const key = idleTimestampKey(auth, user.uid);
  const now = Date.now();
  let storedTimestamp = 0;
  try {
    const saved = Number(window.localStorage.getItem(key) ?? 0);
    if (Number.isFinite(saved) && saved > 0) storedTimestamp = saved;
  } catch {
    // Continue with an in-memory idle timer when browser storage is unavailable.
  }
  const lastSignIn = Date.parse(user.metadata.lastSignInTime ?? "");
  const freshLoginTimestamp = Number.isFinite(lastSignIn)
    && lastSignIn <= now + 30_000
    && now - lastSignIn < 2 * 60 * 1000
    ? lastSignIn
    : 0;
  let lastActivityAt = Math.max(storedTimestamp, freshLoginTimestamp);
  let lastPersistedAt = lastActivityAt;

  const saveActivity = (timestamp: number) => {
    lastActivityAt = timestamp;
    lastPersistedAt = timestamp;
    try {
      window.localStorage.setItem(key, String(timestamp));
    } catch {
      // Keep the idle timer active for this page when browser storage is unavailable.
    }
  };

  const hasExpired = () => {
    try {
      const otherTabActivity = Number(window.localStorage.getItem(key) ?? 0);
      if (otherTabActivity > lastActivityAt) lastActivityAt = otherTabActivity;
    } catch {
      // Fall back to this page's in-memory activity timestamp.
    }

    if (Date.now() - lastActivityAt < INACTIVITY_TIMEOUT_MS) return false;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Signing out still works when browser storage is unavailable.
    }
    void signOut(auth).catch(() => undefined);
    return true;
  };

  if (lastActivityAt > 0 && hasExpired()) return () => undefined;
  if (lastActivityAt === 0) saveActivity(now);

  const recordActivity = () => {
    if (document.visibilityState === "hidden" || hasExpired()) return;
    const timestamp = Date.now();
    lastActivityAt = timestamp;
    if (timestamp - lastPersistedAt >= ACTIVITY_STORAGE_INTERVAL_MS) {
      saveActivity(timestamp);
    }
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== key) return;
    const timestamp = Number(event.newValue ?? 0);
    if (timestamp > lastActivityAt) lastActivityAt = timestamp;
  };

  const activityEvents = ["pointerdown", "keydown", "touchstart", "scroll", "wheel"] as const;
  activityEvents.forEach((eventName) => window.addEventListener(eventName, recordActivity, { passive: true }));
  window.addEventListener("focus", recordActivity);
  window.addEventListener("storage", handleStorage);
  document.addEventListener("visibilitychange", recordActivity);
  const checkInterval = window.setInterval(hasExpired, EXPIRATION_CHECK_INTERVAL_MS);

  return () => {
    activityEvents.forEach((eventName) => window.removeEventListener(eventName, recordActivity));
    window.removeEventListener("focus", recordActivity);
    window.removeEventListener("storage", handleStorage);
    document.removeEventListener("visibilitychange", recordActivity);
    window.clearInterval(checkInterval);
  };
}
