export function goBackOrFallback(fallback: () => void) {
  if (window.history.length > 1) {
    window.history.back();
    return;
  }

  fallback();
}
