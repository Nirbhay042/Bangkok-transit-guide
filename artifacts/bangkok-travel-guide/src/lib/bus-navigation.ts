type Navigate = (to: string, options?: { replace?: boolean }) => void;

const appHistory: string[] = [];
let currentAppLocation: string | null = null;
let browserBackPending = false;

export function recordAppLocation(location: string) {
  const next = location || '/';
  if (browserBackPending) {
    browserBackPending = false;
    const existingIndex = appHistory.lastIndexOf(next);
    if (existingIndex >= 0) appHistory.splice(existingIndex + 1);
    else if (appHistory.at(-1) !== next) appHistory.push(next);
    currentAppLocation = next;
    return;
  }

  if (next === currentAppLocation) return;
  appHistory.push(next);
  if (appHistory.length > 80) appHistory.shift();
  currentAppLocation = next;
}

export function markAppBrowserBack() {
  browserBackPending = true;
}

export function goBackOrFallback(navigate: Navigate, fallback: () => void) {
  if (currentAppLocation && appHistory.at(-1) === currentAppLocation) appHistory.pop();
  const previous = appHistory.at(-1);

  if (previous) {
    currentAppLocation = previous;
    navigate(previous, { replace: true });
    return;
  }

  fallback();
}
