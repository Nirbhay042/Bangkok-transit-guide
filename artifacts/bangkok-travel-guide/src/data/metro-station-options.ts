import metroStationCatalogText from './metro-station-catalog.txt?raw';

export type MetroLineKey =
  | 'bts-sukhumvit'
  | 'bts-silom'
  | 'brt-bangkok'
  | 'arl'
  | 'mrt-purple'
  | 'mrt-blue'
  | 'bts-gold'
  | 'srt-dark-red'
  | 'srt-light-red'
  | 'mrt-yellow'
  | 'mrt-pink';

export type StationLineKey = MetroLineKey;

export type MetroPlannerLine = {
  key: MetroLineKey;
  name: string;
  stations: string[];
};

export type StationOption = {
  name: string;
  lines: StationLineKey[];
  aliases: string[];
};

export type StationCatalogLine = {
  key: StationLineKey;
  stations: Array<{ name: string; aliases: string[] }>;
};

export const ROUTE_NAMES: Record<MetroLineKey, string> = {
  'bts-sukhumvit': 'BTS Sukhumvit Line',
  'bts-silom': 'BTS Silom Line',
  'brt-bangkok': 'BRT Bangkok',
  arl: 'Airport Rail Link',
  'mrt-purple': 'MRT Purple Line',
  'mrt-blue': 'MRT Blue Line',
  'bts-gold': 'BTS Gold Line',
  'srt-dark-red': 'SRT Dark Red Line',
  'srt-light-red': 'SRT Light Red Line',
  'mrt-yellow': 'MRT Yellow Line',
  'mrt-pink': 'MRT Pink Line',
};

export const STATION_LINE_NAMES: Record<StationLineKey, string> = {
  ...ROUTE_NAMES,
  'brt-bangkok': 'BRT Bangkok',
};

export const STATION_LINE_LABEL_COLORS: Record<StationLineKey, string> = {
  'bts-sukhumvit': '#7bc447',
  'bts-silom': '#116314',
  'brt-bangkok': '#fab600',
  arl: '#be2d2c',
  'mrt-purple': '#800080',
  'mrt-blue': '#2522e3',
  'bts-gold': '#a58704',
  'srt-dark-red': '#e10506',
  'srt-light-red': '#fd5353',
  'mrt-yellow': '#c4aa00',
  'mrt-pink': '#ce5981',
};

export const STATION_LINE_ALIASES: Record<string, MetroLineKey[]> = {
  asok: ['bts-sukhumvit', 'mrt-blue'],
  sukhumvit: ['bts-sukhumvit', 'mrt-blue'],
  'sala daeng': ['bts-silom', 'mrt-blue'],
  'si lom': ['bts-silom', 'mrt-blue'],
  'mo chit': ['bts-sukhumvit', 'mrt-blue'],
  'chatuchak park': ['bts-sukhumvit', 'mrt-blue'],
  'ha yaek lat phrao': ['bts-sukhumvit', 'mrt-blue'],
  'phahon yothin': ['bts-sukhumvit', 'mrt-blue'],
  siam: ['bts-sukhumvit', 'bts-silom'],
  'krung thon buri': ['bts-silom', 'bts-gold'],
  'phaya thai': ['bts-sukhumvit', 'arl'],
  'tao poon': ['mrt-blue', 'mrt-purple'],
  'lat phrao': ['mrt-blue', 'mrt-yellow'],
  samrong: ['bts-sukhumvit', 'mrt-yellow'],
  'wat phra sri mahathat': ['bts-sukhumvit', 'mrt-pink'],
  'nonthaburi civic center': ['mrt-purple', 'mrt-pink'],
  makkasan: ['arl', 'mrt-blue'],
  phetchaburi: ['arl', 'mrt-blue'],
  'krung thep aphiwat': ['mrt-blue', 'srt-dark-red', 'srt-light-red'],
  'krung thep aphiwat central terminal': ['mrt-blue', 'srt-dark-red', 'srt-light-red'],
  'bang sue': ['mrt-blue', 'srt-dark-red', 'srt-light-red'],
  'hua mak': ['arl', 'mrt-yellow'],
  sathon: ['brt-bangkok', 'bts-silom'],
};

const CATALOG_LINE_KEYS: Record<string, StationLineKey> = {
  'mrt pink line': 'mrt-pink',
  'mrt purple line': 'mrt-purple',
  'mrt blue line': 'mrt-blue',
  'mrt yellow line': 'mrt-yellow',
  'sukhumvit line': 'bts-sukhumvit',
  'silom line': 'bts-silom',
  'brt bangkok': 'brt-bangkok',
  'airport city line': 'arl',
  'srt light red line': 'srt-light-red',
  'srt dark red line': 'srt-dark-red',
  'apm gold line': 'bts-gold',
};

export function parseStationCatalog(text: string): StationCatalogLine[] {
  const groups: StationCatalogLine[] = [];
  let current: StationCatalogLine | undefined;
  const rows = text.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const lineKey = CATALOG_LINE_KEYS[row.toLocaleLowerCase()];
    if (lineKey) {
      current = { key: lineKey, stations: [] };
      groups.push(current);
      continue;
    }
    if (!current) continue;

    const nextRow = rows[index + 1];
    const aliases = nextRow && /[\u0e00-\u0e7f]/.test(nextRow) ? [nextRow] : [];
    current.stations.push({ name: row, aliases });
    if (aliases.length) index += 1;
  }
  return groups;
}

export const STATION_CATALOG = parseStationCatalog(metroStationCatalogText);

export function normalizeStationName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function routeKeyForLine(id: string, name: string): MetroLineKey | null {
  const normalized = `${id} ${name}`.toLowerCase();
  if (id === 'bts-1' || /sukhumvit/.test(normalized)) return 'bts-sukhumvit';
  if (id === 'bts-2' || /silom/.test(normalized)) return 'bts-silom';
  if (/brt/.test(normalized)) return 'brt-bangkok';
  if (id === 'bts-3' || /gold/.test(normalized)) return 'bts-gold';
  if (id === 'bts-4' || /yellow/.test(normalized)) return 'mrt-yellow';
  if (id === 'bts-5' || /pink/.test(normalized)) return 'mrt-pink';
  if (/bem-blue|blue/.test(normalized)) return 'mrt-blue';
  if (/bem-purple|purple/.test(normalized)) return 'mrt-purple';
  if (/srt-red/.test(normalized)) return 'srt-dark-red';
  return null;
}

export function buildMetroPlannerLines(
  dynamicLines: Array<{ id: string; name: string; stations: Array<{ name: string }> }> = [],
): MetroPlannerLine[] {
  const linesByKey = new Map<MetroLineKey, MetroPlannerLine>();
  STATION_CATALOG.forEach((line) => linesByKey.set(line.key, {
    key: line.key,
    name: ROUTE_NAMES[line.key],
    stations: line.stations.map((station) => station.name),
  }));

  dynamicLines.forEach((line) => {
    const key = routeKeyForLine(line.id, line.name);
    if (!key) return;
    const existing = linesByKey.get(key);
    if (!existing) {
      linesByKey.set(key, { key, name: ROUTE_NAMES[key], stations: line.stations.map((station) => station.name) });
      return;
    }
    const knownStations = new Set(existing.stations.map(normalizeStationName));
    const stations = [...existing.stations];
    line.stations.forEach((station) => {
      const normalized = normalizeStationName(station.name);
      if (normalized && !knownStations.has(normalized)) {
        knownStations.add(normalized);
        stations.push(station.name);
      }
    });
    linesByKey.set(key, { ...existing, stations });
  });

  return [...linesByKey.values()];
}

export function buildMetroStationOptions(mapLines: MetroPlannerLine[]): StationOption[] {
  const options = new Map<string, StationOption>();
  const addOption = (name: string, line: StationLineKey, aliases: string[] = []) => {
    const key = normalizeStationName(name);
    if (!key) return;
    const option = options.get(key) ?? { name, lines: [], aliases: [] };
    if (!option.lines.includes(line)) option.lines.push(line);
    options.set(key, option);
    aliases.forEach((alias) => {
      if (!option.aliases.includes(alias)) option.aliases.push(alias);
    });
  };

  STATION_CATALOG.forEach((line) => line.stations.forEach((station) => (
    addOption(station.name, line.key, station.aliases)
  )));
  mapLines.forEach((line) => line.stations.forEach((name) => addOption(name, line.key)));
  Object.entries(STATION_LINE_ALIASES).forEach(([name, lines]) => {
    lines.forEach((line) => addOption(name, line));
  });
  return [...options.values()];
}
