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

export function getRasterFallbackStyleUrl(theme: MapTheme, customStyleUrl = ''): string {
  if (theme === 'custom') return customStyleUrl.trim();
  if (theme === 'light') return 'mapbox://styles/mapbox/light-v11';
  if (theme === 'dark') return 'mapbox://styles/mapbox/dark-v11';
  if (theme === 'satellite') return 'mapbox://styles/mapbox/satellite-streets-v12';
  return 'mapbox://styles/mapbox/streets-v12';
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

export function normalizeMapboxStyleUrl(value: string): string | null {
  const trimmed = value.trim();
  const mapboxMatch = trimmed.match(/^mapbox:\/\/styles\/([^/]+)\/([^/?#]+)/i);
  const apiMatch = trimmed.match(/^https:\/\/api\.mapbox\.com\/styles\/v1\/([^/]+)\/([^/?#]+)/i);
  const match = mapboxMatch ?? apiMatch;
  return match ? `mapbox://styles/${match[1]}/${match[2]}` : null;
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
