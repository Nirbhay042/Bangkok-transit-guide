export type GoogleMapsLocation = {
  name: string;
  address?: string | null;
  position?: readonly [number, number];
  searchQuery?: string;
};

export function googleMapsLocationUrl(location: GoogleMapsLocation): string {
  const coordinatesFallback = location.position
    && location.position.length === 2
    && location.position.every(Number.isFinite)
    && location.position[0] >= -90
    && location.position[0] <= 90
    && location.position[1] >= -180
    && location.position[1] <= 180
    && !(location.position[0] === 0 && location.position[1] === 0)
    ? `${location.position[0]},${location.position[1]}`
    : '';
  const query = location.searchQuery?.trim()
    || [location.name.trim(), location.address?.trim()]
      .filter((part): part is string => Boolean(part))
      .join(', ')
    || coordinatesFallback;

  if (!query) throw new Error('A place name, address, or valid coordinate is required for Google Maps.');

  const params = new URLSearchParams({ api: '1', query });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function openGoogleMapsLocation(location: GoogleMapsLocation): void {
  window.open(googleMapsLocationUrl(location), '_blank', 'noopener,noreferrer');
}
