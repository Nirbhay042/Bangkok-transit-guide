export type MapTheme = 'streets' | 'light' | 'dark' | 'satellite' | 'custom';

export const MAPBOX_STANDARD_STYLES: Record<Exclude<MapTheme, 'custom'>, string> = {
  streets: 'mapbox://styles/mapbox/standard',
  light: 'mapbox://styles/mapbox/standard',
  dark: 'mapbox://styles/mapbox/standard',
  satellite: 'mapbox://styles/mapbox/standard-satellite',
};

export function getMapStyleUrl(theme: MapTheme, customStyleUrl = ''): string {
  if (theme === 'custom') return customStyleUrl.trim();
  return MAPBOX_STANDARD_STYLES[theme];
}

export function getMapStyleConfig(theme: MapTheme, show3DBuildings: boolean) {
  const lightPreset = theme === 'dark' ? 'night' : theme === 'light' ? 'dawn' : 'day';
  const basemapTheme = theme === 'light' ? 'faded' : theme === 'dark' ? 'monochrome' : 'default';

  return {
    basemap: {
      lightPreset,
      theme: basemapTheme,
      show3dBuildings: show3DBuildings,
    },
  };
}

export function isMapboxStyleUrl(value: string): boolean {
  return /^mapbox:\/\/styles\/[a-z0-9_-]+\/[a-z0-9_-]+(?:\/?)(?:\?.*)?$/i.test(value.trim())
    || /^https:\/\/api\.mapbox\.com\/styles\/v1\/[a-z0-9_-]+\/[a-z0-9_-]+(?:\/?)(?:\?.*)?$/i.test(value.trim());
}

export function getRasterTilesUrl(styleUrl: string, token: string): string | null {
  const value = styleUrl.trim();
  const mapboxMatch = value.match(/^mapbox:\/\/styles\/([^/]+)\/([^/?#]+)/i);
  const apiMatch = value.match(/^https:\/\/api\.mapbox\.com\/styles\/v1\/([^/]+)\/([^/?#]+)/i);
  const match = mapboxMatch ?? apiMatch;
  if (!match) return null;

  const [, owner, styleId] = match;
  return `https://api.mapbox.com/styles/v1/${owner}/${styleId}/tiles/512/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(token)}`;
}
