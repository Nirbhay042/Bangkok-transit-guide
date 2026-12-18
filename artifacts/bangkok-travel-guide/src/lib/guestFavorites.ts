const GUEST_FAVORITES_KEY = 'btg-guest-favorites-v1';

export function readGuestFavoriteIds(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(GUEST_FAVORITES_KEY) ?? '[]');
    return Array.isArray(value)
      ? [...new Set(value.filter((item): item is string => typeof item === 'string'))]
      : [];
  } catch {
    return [];
  }
}

export function saveGuestFavoriteIds(ids: Iterable<string>): string[] {
  const value = [...new Set(ids)];
  try {
    window.localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify(value));
  } catch {
    // Keep the current page usable when browser storage is unavailable.
  }
  return value;
}
