import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Minus, Plus, RotateCcw, ZoomIn } from 'lucide-react';
import {
  getGetMetroLinesQueryKey,
  useGetMetroLines,
  type GetMetroLinesQueryResult,
} from '@workspace/api-client-react';
import metroStationCatalogText from '../data/metro-station-catalog.txt?raw';
import { useLanguage, getStaticTranslation } from '../i18n/LanguageProvider';
import { metroFieldTranslations } from '../i18n/metroFieldTranslations';
import './MetroMapPlanner.css';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 6;
const ZOOM_STEP = 0.5;
const DEFAULT_ZOOM = 1;

type RouteKey =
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

type StationLineKey = RouteKey;

type PlannerLine = {
  key: RouteKey;
  name: string;
  stations: string[];
};

type StationOption = {
  name: string;
  lines: StationLineKey[];
  aliases: string[];
};

const METRO_LINES_CACHE_KEY = 'bangkok-guide.metro-lines.v1';

function readCachedMetroLines(): GetMetroLinesQueryResult | undefined {
  try {
    const value = localStorage.getItem(METRO_LINES_CACHE_KEY);
    if (!value) return undefined;
    const cached = JSON.parse(value) as GetMetroLinesQueryResult;
    if (!Array.isArray(cached.lines) || !Array.isArray(cached.warnings)) return undefined;
    return cached;
  } catch {
    return undefined;
  }
}

const ROUTE_NAMES: Record<RouteKey, string> = {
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

const MAP_LEGEND_NAMES: Record<RouteKey, string> = {
  ...ROUTE_NAMES,
  arl: 'Airport City Line',
  'bts-gold': 'APM Gold Line',
};

const ROUTE_STROKE_COLORS: Record<RouteKey, string> = {
  'bts-sukhumvit': '#80bf46',
  'bts-silom': '#197638',
  'brt-bangkok': '#fab600',
  arl: '#b52836',
  'mrt-purple': '#790098',
  'mrt-blue': '#2639cf',
  'bts-gold': '#b39b1c',
  'srt-dark-red': '#d51f28',
  'srt-light-red': '#ed5c62',
  'mrt-yellow': '#f0d200',
  'mrt-pink': '#c7558b',
};

const STATION_LINE_NAMES: Record<StationLineKey, string> = {
  ...ROUTE_NAMES,
  'brt-bangkok': 'BRT Bangkok',
};

const STATION_LINE_LABEL_COLORS: Record<StationLineKey, string> = {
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

type StationCatalogLine = {
  key: StationLineKey;
  stations: Array<{ name: string; aliases: string[] }>;
};

function parseStationCatalog(text: string): StationCatalogLine[] {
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

const STATION_CATALOG = parseStationCatalog(metroStationCatalogText);
const MAP_HORIZONTAL_SCALE = 0.42;
const MAP_HORIZONTAL_OFFSET = 270;
const MAP_VERTICAL_SCALE = 0.59;
const MAP_VERTICAL_OFFSET = -20;
const MAP_REFERENCE_WIDTH = 1024;
const MAP_REFERENCE_HEIGHT = 518;

type MapPoint = { x: number; y: number };

const MAP_GEOMETRY: Record<StationLineKey, MapPoint[]> = {
  'mrt-pink': [{ x: 195, y: 185 }, { x: 360, y: 185 }, { x: 520, y: 185 }, { x: 700, y: 185 }, { x: 850, y: 190 }, { x: 960, y: 225 }, { x: 1030, y: 305 }],
  'mrt-purple': [{ x: 160, y: 500 }, { x: 160, y: 575 }, { x: 280, y: 575 }, { x: 410, y: 575 }, { x: 505, y: 650 }],
  'mrt-blue': [{ x: 160, y: 770 }, { x: 160, y: 650 }, { x: 365, y: 485 }, { x: 300, y: 405 }, { x: 385, y: 365 }, { x: 510, y: 365 }, { x: 615, y: 330 }, { x: 710, y: 330 }, { x: 725, y: 430 }, { x: 690, y: 515 }, { x: 625, y: 555 }, { x: 570, y: 520 }, { x: 570, y: 610 }, { x: 500, y: 675 }, { x: 410, y: 750 }, { x: 325, y: 770 }],
  'mrt-yellow': [{ x: 675, y: 315 }, { x: 810, y: 315 }, { x: 810, y: 420 }, { x: 810, y: 555 }, { x: 810, y: 660 }, { x: 760, y: 700 }],
  'bts-sukhumvit': [{ x: 850, y: 85 }, { x: 710, y: 145 }, { x: 605, y: 285 }, { x: 555, y: 375 }, { x: 650, y: 470 }, { x: 755, y: 575 }, { x: 845, y: 675 }, { x: 845, y: 770 }],
  'bts-silom': [{ x: 555, y: 390 }, { x: 555, y: 445 }, { x: 545, y: 500 }, { x: 535, y: 565 }, { x: 570, y: 610 }, { x: 520, y: 665 }, { x: 160, y: 690 }],
  'bts-gold': [{ x: 540, y: 610 }, { x: 580, y: 650 }, { x: 610, y: 690 }],
  'srt-dark-red': [{ x: 530, y: 85 }, { x: 530, y: 185 }, { x: 530, y: 300 }, { x: 530, y: 350 }, { x: 530, y: 410 }],
  'srt-light-red': [{ x: 205, y: 440 }, { x: 360, y: 440 }, { x: 530, y: 415 }, { x: 400, y: 400 }, { x: 285, y: 400 }],
  arl: [{ x: 1020, y: 530 }, { x: 890, y: 530 }, { x: 760, y: 530 }, { x: 650, y: 530 }, { x: 565, y: 530 }],
  'brt-bangkok': [{ x: 445, y: 600 }, { x: 510, y: 630 }, { x: 510, y: 680 }, { x: 460, y: 730 }, { x: 360, y: 760 }, { x: 300, y: 720 }, { x: 260, y: 675 }],
};

const MAP_WAYPOINT_STATIONS: Partial<Record<StationLineKey, number[]>> = {
  'mrt-pink': [0, 3, 7, 12, 17, 23, 29],
  'mrt-purple': [0, 3, 7, 11, 15],
  'mrt-blue': [0, 2, 4, 6, 9, 12, 15, 18, 20, 22, 25, 28, 31, 34, 36, 38],
  'mrt-yellow': [0, 4, 8, 12, 16, 22],
  'bts-sukhumvit': [0, 6, 13, 20, 27, 34, 40, 46],
  'bts-silom': [0, 2, 4, 6, 8, 11, 13],
  'bts-gold': [0, 1, 2],
  'srt-dark-red': [0, 2, 4, 6, 9],
  'srt-light-red': [0, 1, 2, 3, 4],
  arl: [0, 2, 4, 6, 7],
  'brt-bangkok': [0, 2, 4, 6, 8, 10, 11],
};

function pointOnMapRoute(line: StationCatalogLine, index: number): MapPoint {
  const anchors = MAP_GEOMETRY[line.key];
  const stops = MAP_WAYPOINT_STATIONS[line.key] ?? [];
  const lastStop = line.stations.length - 1;
  const pairs = anchors.map((point, anchorIndex) => ({
    point,
    stationIndex: Math.max(0, Math.min(lastStop, stops[anchorIndex] ?? Math.round(anchorIndex * lastStop / Math.max(1, anchors.length - 1)))),
  }));
  let rightIndex = pairs.findIndex((pair) => pair.stationIndex >= index);
  if (rightIndex < 0) rightIndex = pairs.length - 1;
  const right = pairs[rightIndex]!;
  const left = pairs[Math.max(0, rightIndex - 1)]!;
  const span = right.stationIndex - left.stationIndex;
  const ratio = span ? (index - left.stationIndex) / span : 0;
  return {
    x: (MAP_HORIZONTAL_OFFSET + (left.point.x + (right.point.x - left.point.x) * ratio) * MAP_HORIZONTAL_SCALE) * (MAP_REFERENCE_WIDTH / 1080),
    y: (MAP_VERTICAL_OFFSET + (left.point.y + (right.point.y - left.point.y) * ratio) * MAP_VERTICAL_SCALE) * (MAP_REFERENCE_HEIGHT / 560),
  };
}

function escapeSvg(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  }[character] ?? character));
}

type UpperReferenceLabel = {
  name: string;
  x: number;
  y: number;
  lines?: string[];
};

// Coordinates are read from the user's high-resolution upper-map reference
// and aligned to the existing full-map screenshot.
const UPPER_REFERENCE_LABELS: UpperReferenceLabel[] = [
  { name: 'Yaek Pak Kret', x: 220, y: 273, lines: ['Yaek Pak Kret'] },
  { name: 'Pak Kret Bypass', x: 341, y: 230, lines: ['Pak Kret', 'Bypass'] },
  { name: 'Chaeng Watthana–Pak Kret 28', x: 410, y: 306, lines: ['Chaeng Watthana', 'Pak Kret 28'] },
  { name: 'Si Rat', x: 473, y: 232 },
  { name: 'Muang Thong Thani', x: 540, y: 300, lines: ['Muang Thong', 'Thani'] },
  { name: 'Chaeng Watthana 14', x: 618, y: 236, lines: ['Chaeng Watthana', '14'] },
  { name: 'Government Complex', x: 675, y: 306, lines: ['Government', 'Complex'] },
  { name: 'National Telecom', x: 742, y: 230, lines: ['National', 'Telecom'] },
  { name: 'Lak Si', x: 784, y: 300 },
  { name: 'Rajabhat Phranakhon', x: 875, y: 305, lines: ['Rajabhat', 'Phranakhon'] },
  { name: 'Wat Phra Sri Mahathat', x: 898, y: 230, lines: ['Wat Phra Sri', 'Mahathat'] },
  { name: 'Ram Inthra 3', x: 1003, y: 230, lines: ['Ram Inthra', '3'] },
  { name: 'Lat Pla Khao', x: 1058, y: 230, lines: ['Lat Pla', 'Khao'] },
  { name: 'Ram Inthra Kor Mor 4', x: 1115, y: 305, lines: ['Ram Inthra', 'Kor Mor 4'] },
  { name: 'Maiyalap', x: 1175, y: 241 },
  { name: 'Ram Inthra Kor Mor 6', x: 1296, y: 230, lines: ['Ram Inthra', 'Kor Mor 6'] },
  { name: 'Vacharaphol', x: 1233, y: 300 },
  { name: 'Khu Bon', x: 1350, y: 305 },
  { name: 'Ram Inthra Kor Mor 9', x: 1413, y: 230, lines: ['Ram Inthra', 'Kor Mor 9'] },
  { name: 'Outer Ring Road–Ram Inthra', x: 1544, y: 249, lines: ['Outer Ring Road', 'Ram Inthra'] },
  { name: 'Nopparat', x: 1458, y: 316 },
  { name: 'Bang Chan', x: 1485, y: 358 },
  { name: 'Setthabutbamphen', x: 1497, y: 400 },
  { name: 'Min Buri Market', x: 1533, y: 448 },
  { name: 'Min Buri', x: 1593, y: 490 },

  { name: 'Rangsit', x: 846, y: 34 },
  { name: 'Lak Hok', x: 848, y: 92 },
  { name: 'Don Mueang', x: 855, y: 149 },
  { name: 'Kan Kheha', x: 757, y: 198 },
  { name: 'Thung Song Hong', x: 860, y: 350, lines: ['Thung Song', 'Hong'] },
  { name: 'Bang Khen', x: 856, y: 449 },
  { name: 'Wat Samian Nari', x: 854, y: 547, lines: ['Wat Samian', 'Nari'] },
  { name: 'Chatuchak', x: 855, y: 640 },

  { name: 'Royal Thai Air Force Museum', x: 1101, y: 49, lines: ['Royal Thai Air Force', 'Museum'] },
  { name: 'Khu Khot', x: 1367, y: 48 },
  { name: 'Yaek Kor Por Aor', x: 1260, y: 80, lines: ['Yaek Kor', 'Por Aor'] },
  { name: 'Bhumibol Adulyadej Hospital', x: 1056, y: 83, lines: ['Bhumibol Adulyadej', 'Hospital'] },
  { name: 'Saphan Mai', x: 1047, y: 116 },
  { name: 'Sai Yud', x: 994, y: 148 },
  { name: 'Phahon Yothin 59', x: 937, y: 180, lines: ['Phahon Yothin', '59'] },
  { name: '11th Infantry Regiment', x: 988, y: 316, lines: ['11th Infantry', 'Regiment'] },
  { name: 'Bang Bua', x: 988, y: 366 },
  { name: 'Royal Forest Department', x: 1017, y: 416, lines: ['Royal Forest', 'Department'] },
  { name: 'Kasetsart University', x: 1014, y: 466, lines: ['Kasetsart', 'University'] },
  { name: 'Sena Nikhom', x: 993, y: 515 },
  { name: 'Ratchayothin', x: 995, y: 566 },
  { name: 'Phahon Yothin 24', x: 1017, y: 615, lines: ['Phahon Yothin', '24'] },
  { name: 'Ha Yaek Lat Phrao', x: 1006, y: 657, lines: ['Ha Yaek Lat Phrao'] },

  { name: 'Khlong Bang Phai', x: 163, y: 540, lines: ['Khlong', 'Bang Phai'] },
  { name: 'Talad Bang Yai', x: 135, y: 607, lines: ['Talad', 'Bang Yai'] },
  { name: 'Sam Yaek Bang Yai', x: 121, y: 657, lines: ['Sam Yaek', 'Bang Yai'] },
  { name: 'Bang Phlu', x: 217, y: 702 },
  { name: 'Bang Rak Yai', x: 263, y: 615, lines: ['Bang', 'Rak Yai'] },
  { name: 'Bang Rak Noi Tha It', x: 333, y: 696, lines: ['Bang Rak', 'Noi Tha It'] },
  { name: 'Sai Ma', x: 367, y: 623 },
  { name: 'Phra Nangklao Bridge', x: 410, y: 699, lines: ['Phra Nangklao', 'Bridge'] },
  { name: 'Yaek Nonthaburi 1', x: 480, y: 627, lines: ['Yaek Nonthaburi', '1'] },
  { name: 'Bang Krasor', x: 517, y: 702 },
  { name: 'Nonthaburi Civic Center', x: 614, y: 614, lines: ['Nonthaburi', 'Civic Center'] },
  { name: 'Ministry of Public Health', x: 658, y: 664, lines: ['Ministry of', 'Public Health'] },
  { name: 'Yaek Tiwanon', x: 689, y: 705, lines: ['Yaek', 'Tiwanon'] },
  { name: 'Wong Sawang', x: 813, y: 690 },
  { name: 'Bang Pho', x: 715, y: 730 },
  { name: 'Bang Son', x: 790, y: 730 },
];

const MIDDLE_REFERENCE_LABELS: UpperReferenceLabel[] = [
  { name: 'Bang Phlu', x: 195, y: 12 },
  { name: 'Bang Rak Yai', x: 279, y: 12, lines: ['Bang Rak', 'Yai'] },
  { name: 'Bang Rak Noi Tha It', x: 312, y: 12, lines: ['Bang Rak Noi', 'Tha It'] },
  { name: 'Phra Nangklao Bridge', x: 410, y: 12, lines: ['Phra Nangklao', 'Bridge'] },
  { name: 'Bang Krasor', x: 495, y: 12 },
  { name: 'Yaek Tiwanon', x: 672, y: 20, lines: ['Yaek', 'Tiwanon'] },
  { name: 'Wong Sawang', x: 715, y: 63, lines: ['Wong', 'Sawang'] },
  { name: 'Chatuchak Park', x: 857, y: 37, lines: ['Chatuchak', 'Park'] },
  { name: 'Kamphaeng Phet', x: 854, y: 88, lines: ['Kamphaeng', 'Phet'] },
  { name: 'Mo Chit', x: 958, y: 80 },
  { name: 'Ratchadaphisek', x: 1098, y: 141 },
  { name: 'Lat Phrao 101', x: 1302, y: 140, lines: ['Lat Phrao 101'] },
  { name: 'Bang Pho', x: 614, y: 131 },
  { name: 'Bang Son', x: 676, y: 131 },
  { name: 'Tao Poon', x: 704, y: 195, lines: ['Tao', 'Poon'] },
  { name: 'Bang Sue', x: 787, y: 162, lines: ['Bang', 'Sue'] },
  { name: 'Saphan Khwai', x: 917, y: 188, lines: ['Saphan', 'Khwai'] },
  { name: 'Sutthisan', x: 1080, y: 197 },
  { name: 'Bang Kapi', x: 1308, y: 206 },
  { name: 'Taling Chan', x: 229, y: 181 },
  { name: 'Bang Bamru', x: 460, y: 240 },
  { name: 'Bang O', x: 605, y: 223 },
  { name: 'Ari', x: 853, y: 239 },
  { name: 'Sanam Pao', x: 734, y: 264 },
  { name: 'Bang Phlat', x: 560, y: 273 },
  { name: 'Huai Khwang', x: 1069, y: 265 },
  { name: 'Yaek Lam Sali', x: 1321, y: 281, lines: ['Yaek Lam', 'Sali'] },
  { name: 'Thailand Cultural Centre', x: 1067, y: 305, lines: ['Thailand Cultural', 'Centre'] },
  { name: 'Victory Monument', x: 693, y: 313, lines: ['Victory', 'Monument'] },
  { name: 'Sirindhorn', x: 499, y: 330 },
  { name: 'Phra Ram 9', x: 982, y: 347 },
  { name: 'Ratchaprarop', x: 796, y: 357 },
  { name: 'Si Kritha', x: 1297, y: 355 },
  { name: 'Bang Yi Khan', x: 452, y: 390 },
  { name: 'Phaya Thai', x: 641, y: 390 },
  { name: 'Phetchaburi', x: 970, y: 389 },
  { name: 'Ban Thap Chang', x: 1435, y: 398, lines: ['Ban Thap', 'Chang'] },
  { name: 'Hua Mak', x: 1303, y: 405 },
  { name: 'Ramkhamhaeng', x: 1096, y: 406 },
  { name: 'Lat Krabang', x: 1620, y: 389, lines: ['Lat', 'Krabang'] },
  { name: 'Makkasan', x: 875, y: 430 },
  { name: 'Bang Khun Non', x: 400, y: 448, lines: ['Bang Khun', 'Non'] },
  { name: 'Ratchathewi', x: 636, y: 455 },
  { name: 'Sukhumvit', x: 967, y: 472 },
  { name: 'Siam', x: 720, y: 480 },
  { name: 'Chit Lom', x: 770, y: 470, lines: ['Chit', 'Lom'] },
  { name: 'Phloen Chit', x: 820, y: 470, lines: ['Phloen', 'Chit'] },
  { name: 'Nana', x: 870, y: 480 },
  { name: 'Asok', x: 951, y: 505 },
  { name: 'Fai Chai', x: 316, y: 505 },
  { name: 'Kalantan', x: 1295, y: 484 },
  { name: 'National Stadium', x: 614, y: 528, lines: ['National', 'Stadium'] },
  { name: 'Ratchadamri', x: 789, y: 539 },
  { name: 'Si Nut', x: 1293, y: 539 },
  { name: 'Phrom Phong', x: 1009, y: 540, lines: ['Phrom Phong'] },
  { name: 'Charan 13', x: 266, y: 555 },
  { name: 'Queen Sirikit National Convention Centre', x: 881, y: 556, lines: ['QSNCC'] },
  { name: 'Suvarnabhumi Airport', x: 1620, y: 553, lines: ['Suvarnabhumi', '(Airport)'] },
  { name: 'Tha Phra', x: 185, y: 580 },
  { name: 'Sala Daeng', x: 716, y: 580, lines: ['Sala', 'Daeng'] },
  { name: 'Thong Lo', x: 1035, y: 573 },
  { name: 'Itsaraphap', x: 304, y: 590 },
  { name: 'Hua Lamphong', x: 586, y: 590 },
  { name: 'Lumphini', x: 820, y: 589 },
  { name: 'Srinagarindra 38', x: 1316, y: 592, lines: ['Srinagarindra', '38'] },
  { name: 'Sam Yot', x: 458, y: 610 },
  { name: 'Sanam Chai', x: 382, y: 610 },
  { name: 'Wat Mangkon', x: 518, y: 626 },
  { name: 'Sam Yan', x: 640, y: 625 },
  { name: 'Si Lom', x: 716, y: 642 },
  { name: 'Khlong Toei', x: 930, y: 650, lines: ['Khlong', 'Toei'] },
  { name: 'Ekkamai', x: 1040, y: 620 },
  { name: 'Phra Khanong', x: 1095, y: 640, lines: ['Phra', 'Khanong'] },
  { name: 'On Nut', x: 1123, y: 672 },
  { name: 'Chong Nonsi', x: 694, y: 667, lines: ['Chong Nonsi'] },
  { name: 'Saint Louis', x: 743, y: 739, lines: ['Saint Louis'] },
  { name: 'Akhan Songkhro', x: 820, y: 700, lines: ['Akhan', 'Songkhro'] },
  { name: 'Technic Krungthep', x: 885, y: 734, lines: ['Technic', 'Krungthep'] },
  { name: 'Thanon Chan', x: 879, y: 780, lines: ['Thanon Chan'] },
  { name: 'Ratchaphruek', x: 294, y: 773 },
  { name: 'Bang Phai', x: 170, y: 640 },
  { name: 'Pho Nimit', x: 378, y: 680, lines: ['Pho', 'Nimit'] },
  { name: 'Talat Phlu', x: 304, y: 689 },
  { name: 'Khlong San', x: 450, y: 680, lines: ['Khlong San'] },
  { name: 'Charoen Nakhon', x: 570, y: 680, lines: ['Charoen', 'Nakhon'] },
  { name: 'Surasak', x: 662, y: 697 },
  { name: 'Bang Wa', x: 199, y: 706 },
  { name: 'Bang Chak', x: 1168, y: 707 },
  { name: 'Wutthakat', x: 229, y: 755 },
  { name: 'Wongwian Yai', x: 453, y: 755, lines: ['Wongwian', 'Yai'] },
  { name: 'Krung Thon Buri', x: 529, y: 762, lines: ['Krung', 'Thonburi'] },
  { name: 'Saphan Taksin', x: 595, y: 760, lines: ['Saphan', 'Taksin'] },
  { name: 'Phetkasem 48', x: 223, y: 789 },
  { name: 'Punnawithi', x: 1073, y: 747 },
  { name: 'Udom Suk', x: 1078, y: 789 },
  { name: 'Si Udom', x: 1297, y: 689 },
  { name: 'Si Iam', x: 1294, y: 739 },
  { name: 'Si La Salle', x: 1312, y: 789 },
  { name: 'Suan Luang Rama IX', x: 1310, y: 640, lines: ['Suan Luang', 'Rama IX'] },
];

// Coordinates are read from the user's lower-map crop. This crop is a
// different zoom level, so it uses its own alignment to the same base image.
const LOWER_REFERENCE_LABELS: UpperReferenceLabel[] = [
  { name: 'Phasi Charoen', x: 224, y: 414, lines: ['Phasi Charoen'] },
  { name: 'Bang Khae', x: 219, y: 459 },
  { name: 'Lak Song', x: 214, y: 509 },
  { name: 'Rama III Bridge', x: 330, y: 414, lines: ['Rama III Bridge'] },
  { name: 'Charoen Rat', x: 433, y: 408 },
  { name: 'Wat Dokmai', x: 554, y: 408 },
  { name: 'Rama IX Bridge', x: 505, y: 453, lines: ['Rama IX Bridge'] },
  { name: 'Wat Pariwat', x: 604, y: 456 },
  { name: 'Nararam III', x: 714, y: 395 },
  { name: 'Wat Dan', x: 714, y: 427 },
  { name: 'Bang Na', x: 880, y: 403 },
  { name: 'Bearing', x: 879, y: 434 },
  { name: 'Samrong', x: 877, y: 465 },
  { name: 'Pu Chao', x: 874, y: 492 },
  { name: 'Chang Erawan', x: 864, y: 524 },
  { name: 'Royal Thai Naval Academy', x: 969, y: 548, lines: ['Royal Thai Naval', 'Academy'] },
  { name: 'Pak Nam', x: 989, y: 574 },
  { name: 'Srinagarindra', x: 1012, y: 604 },
  { name: 'Phraek Sa', x: 1054, y: 624 },
  { name: 'Sai Luat', x: 1055, y: 655 },
  { name: 'Kheha', x: 1084, y: 682 },
  { name: 'Si Bearing', x: 1039, y: 403 },
  { name: 'Si Dan', x: 1039, y: 434 },
  { name: 'Thipphawan', x: 929, y: 453 },
  { name: 'Si Thepha', x: 984, y: 490 },
];

function createBangkokMapSvg() {
  const interchangeNames = new Set([
    'Asok', 'Bang Sue', 'Bang Wa', 'Chatuchak Park', 'Ha Yaek Lat Phrao',
    'Hua Mak', 'Krung Thon Buri', 'Lak Si', 'Lat Phrao', 'Mo Chit',
    'Nonthaburi Civic Center', 'Phaya Thai', 'Samrong', 'Siam',
    'Tao Poon', 'Wat Phra Sri Mahathat',
  ].map(normalizeStationName));
  const stationLines = new Map<string, Set<StationLineKey>>();
  STATION_CATALOG.forEach((line) => line.stations.forEach((station) => {
    const name = normalizeStationName(station.name);
    const lines = stationLines.get(name) ?? new Set<StationLineKey>();
    lines.add(line.key);
    stationLines.set(name, lines);
  }));
  const middleNames = new Set(MIDDLE_REFERENCE_LABELS.map((label) => normalizeStationName(label.name)));
  const lowerNames = new Set(LOWER_REFERENCE_LABELS.map((label) => normalizeStationName(label.name)));
  const referenceLabels = [
    ...UPPER_REFERENCE_LABELS
      .filter((label) => !middleNames.has(normalizeStationName(label.name)) && !lowerNames.has(normalizeStationName(label.name)))
      .map((label) => ({ label, x: 294.8 + label.x * 0.245, y: 22 + label.y * 0.2443 })),
    ...MIDDLE_REFERENCE_LABELS
      .filter((label) => !lowerNames.has(normalizeStationName(label.name)))
      .map((label) => ({ label, x: 301.2 + label.x * 0.245, y: 189 + label.y * 0.2443 })),
    ...LOWER_REFERENCE_LABELS
      .map((label) => ({ label, x: 276.8 + label.x * 0.3309, y: 260.9 + label.y * 0.3299 })),
  ];
  const referenceStationName = (name: string) => {
    switch (name) {
      case 'Charoen Rat': return 'Charoenrat';
      case 'Queen Sirikit National Convention Centre': return 'QSNCC';
      case 'Ratchaphruek': return 'Ratchapruek';
      case 'Ratchaprarop': return 'Ratcha-prarop';
      case 'Tha Phra': return 'Tha Phra U';
      default: return name;
    }
  };
  const referenceLabelNames = new Set(
    referenceLabels.map(({ label }) => normalizeStationName(referenceStationName(label.name))),
  );
  const referenceLabelMarkup = referenceLabels.map(({ label, x, y }) => {
    const rows = label.lines ?? [label.name];
    const lineHeight = 3.2;
    const firstLineY = y - ((rows.length - 1) * lineHeight) / 2;
    const tspans = rows.map((row, index) => (
      `<tspan x="${x.toFixed(1)}" dy="${index === 0 ? 0 : lineHeight}">${escapeSvg(row)}</tspan>`
    )).join('');
    return `<text data-station-name="${escapeSvg(referenceStationName(label.name))}" x="${x.toFixed(1)}" y="${firstLineY.toFixed(1)}" text-anchor="middle" class="station-label station-label--reference">${tspans}</text>`;
  }).join('');
  const renderedFallbackLabels = new Set<string>();
  const paths = STATION_CATALOG.map((line) => {
    const points = line.stations.map((_, index) => pointOnMapRoute(line, index));
    const d = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
    return `<path data-route-key="${line.key}" aria-label="${escapeSvg(ROUTE_NAMES[line.key])}" d="${d}" fill="none" stroke="${ROUTE_STROKE_COLORS[line.key]}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');
  const stationArtwork = STATION_CATALOG.map((line) => line.stations.map((station, index) => {
    const point = pointOnMapRoute(line, index);
    const previous = pointOnMapRoute(line, Math.max(0, index - 1));
    const next = pointOnMapRoute(line, Math.min(line.stations.length - 1, index + 1));
    const tangentX = next.x - previous.x;
    const tangentY = next.y - previous.y;
    const tangentLength = Math.max(1, Math.hypot(tangentX, tangentY));
    const side = index % 2 ? 1 : -1;
    const dx = -tangentY / tangentLength * 13 * side;
    const dy = tangentX / tangentLength * 13 * side;
    const anchor = dx > 5 ? 'start' : dx < -5 ? 'end' : 'middle';
    const x = point.x + dx;
    const y = point.y + dy + (dy > 0 ? 2 : -1);
    const normalizedName = normalizeStationName(station.name);
    const isPriority = interchangeNames.has(normalizedName) || (stationLines.get(normalizedName)?.size ?? 0) > 1;
    const hasReferenceLabel = referenceLabelNames.has(normalizedName);
    const shouldRenderFallback = !renderedFallbackLabels.has(normalizedName) && (!hasReferenceLabel || isPriority);
    if (shouldRenderFallback) renderedFallbackLabels.add(normalizedName);
    const fallbackLabel = shouldRenderFallback
      ? `<text data-station-name="${escapeSvg(station.name)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" class="station-label station-label--fallback">${escapeSvg(station.name)}</text>`
      : '';
    return `<g class="map-station" data-line="${line.key}" data-station-name="${escapeSvg(station.name)}" data-label-priority="${isPriority}" data-has-reference-label="${hasReferenceLabel}"><circle class="station-node" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="3.2" fill="${ROUTE_STROKE_COLORS[line.key]}" stroke="#fffdf8" stroke-width="1.4"/>${fallbackLabel}</g>`;
  }).join('')).join('');
  const legend = (Object.keys(ROUTE_NAMES) as RouteKey[]).map((key, index) => {
    const y = 16 + index * 13;
    return `<g class="map-legend-item" transform="translate(16 ${y})"><path d="M0 0h12" fill="none" stroke="${ROUTE_STROKE_COLORS[key]}" stroke-width="3" stroke-linecap="round"/><text x="17" y="2.7" class="legend-label">${escapeSvg(MAP_LEGEND_NAMES[key])}</text></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_REFERENCE_WIDTH}" height="${MAP_REFERENCE_HEIGHT}" viewBox="0 0 ${MAP_REFERENCE_WIDTH} ${MAP_REFERENCE_HEIGHT}" data-map-content="bangkok-rail-network"><rect class="map-paper" width="${MAP_REFERENCE_WIDTH}" height="${MAP_REFERENCE_HEIGHT}" rx="8"/><g data-network-routes="">${paths}</g><g data-network-stations="">${stationArtwork}</g><g data-reference-stations="">${referenceLabelMarkup}</g><g data-map-legend="" aria-label="Transit line legend"><rect class="map-legend-surface" x="8" y="8" width="190" height="155" rx="7"/>${legend}</g></svg>`;
}

const mapSourceMarkup = createBangkokMapSvg();

const ROUTE_STROKE_WIDTHS = new Set(['5', '4.5', '4.252', '4.025', '6.038', '1.417', '2.013']);

type SvgMapPoint = { x: number; y: number };
type SvgRouteSample = { distanceAlong: number; point: SvgMapPoint };
type SvgRoutePath = {
  path: SVGPathElement;
  matrix: DOMMatrix;
  length: number;
  start: SvgMapPoint;
  end: SvgMapPoint;
  samples?: SvgRouteSample[];
  startNode?: string;
  endNode?: string;
};
type SvgStationAnchor = {
  routePath: SvgRoutePath;
  distanceAlong: number;
  point: SvgMapPoint;
  labelPoint: SvgMapPoint;
  labelScore: number;
  labelDistance: number;
};
type RouteTraversal = {
  routePath: SvgRoutePath;
  fromLength: number;
  toLength: number;
};

const ROUTE_PATH_CACHE = new WeakMap<SVGSVGElement, Map<RouteKey, SvgRoutePath[]>>();

function findStationLabelPoints(svg: SVGSVGElement, stationName: string) {
  const target = normalizeStationName(stationName);
  if (!target) return [];
  const matches: Array<{ point: SvgMapPoint; score: number }> = [];

  Array.from(svg.querySelectorAll('text')).forEach((textElement) => {
    if (textElement.closest('[data-map-legend]')) return;
    const tspans = Array.from(textElement.querySelectorAll('tspan'));
    const candidates: Element[] = textElement.hasAttribute('data-station-name')
      ? [textElement]
      : tspans.length ? tspans : [textElement];
    candidates.forEach((candidate) => {
      const label = normalizeStationName(
        candidate.getAttribute('data-station-name') ?? candidate.textContent ?? '',
      );
      const score = label === target
        ? 0
        : label.length >= 4 && label.includes(target)
          ? 1
          : target.length >= 4 && target.includes(label)
            ? 2
            : null;
      if (score === null) return;

      try {
        const graphicsElement = candidate as SVGGraphicsElement;
        const box = graphicsElement.getBBox();
        const matrix = graphicsElement.getCTM();
        if (!matrix || (!box.width && !box.height)) return;
        const point = svg.createSVGPoint();
        point.x = box.x + box.width / 2;
        point.y = box.y + box.height / 2;
        const mapped = point.matrixTransform(matrix);
        matches.push({ point: { x: mapped.x, y: mapped.y }, score });
      } catch {
        // Ignore text entries whose geometry is not available in this browser.
      }
    });
  });

  return matches;
}

function createRoutePaths(svg: SVGSVGElement, routeKey: RouteKey): SvgRoutePath[] {
  const cachedByRoute = ROUTE_PATH_CACHE.get(svg);
  const cached = cachedByRoute?.get(routeKey);
  if (cached?.length && cached.every(({ path }) => path.isConnected)) {
    cached.forEach((routePath) => {
      const matrix = routePath.path.getCTM();
      if (!matrix) return;
      routePath.matrix = matrix;
      const start = routePath.path.getPointAtLength(0).matrixTransform(matrix);
      const end = routePath.path.getPointAtLength(routePath.length).matrixTransform(matrix);
      routePath.start = { x: start.x, y: start.y };
      routePath.end = { x: end.x, y: end.y };
    });
    return cached;
  }

  const color = ROUTE_STROKE_COLORS[routeKey].toLowerCase();
  const uniquePaths = new Map<string, SvgRoutePath>();

  Array.from(svg.querySelectorAll('path[stroke]')).forEach((element) => {
    const path = element as SVGPathElement;
    if (path.getAttribute('data-route-key') !== routeKey) return;
    if ((path.getAttribute('stroke') ?? '').toLowerCase() !== color) return;
    if (!ROUTE_STROKE_WIDTHS.has(path.getAttribute('stroke-width') ?? '')) return;

    try {
      const matrix = path.getCTM();
      const pathData = path.getAttribute('d');
      if (!matrix || !pathData) return;

      const key = `${pathData}|${matrix.a},${matrix.b},${matrix.c},${matrix.d},${matrix.e},${matrix.f}`;
      if (uniquePaths.has(key)) return;

      const length = path.getTotalLength();
      if (!length) return;
      const startLocal = path.getPointAtLength(0);
      const endLocal = path.getPointAtLength(length);
      const startMapped = startLocal.matrixTransform(matrix);
      const endMapped = endLocal.matrixTransform(matrix);
      uniquePaths.set(key, {
        path,
        matrix,
        length,
        start: { x: startMapped.x, y: startMapped.y },
        end: { x: endMapped.x, y: endMapped.y },
      });
    } catch {
      // Ignore paths whose SVG geometry is not available.
    }
  });

  const paths = [...uniquePaths.values()];
  const cache = cachedByRoute ?? new Map<RouteKey, SvgRoutePath[]>();
  cache.set(routeKey, paths);
  if (!cachedByRoute) ROUTE_PATH_CACHE.set(svg, cache);
  return paths;
}

function getRouteSamples(routePath: SvgRoutePath): SvgRouteSample[] {
  if (routePath.samples) return routePath.samples;
  const count = Math.min(240, Math.max(24, Math.ceil(routePath.length / 3)));
  const samples: SvgRouteSample[] = [];
  for (let index = 0; index <= count; index += 1) {
    const distanceAlong = routePath.length * index / count;
    const local = routePath.path.getPointAtLength(distanceAlong);
    samples.push({ distanceAlong, point: { x: local.x, y: local.y } });
  }
  routePath.samples = samples;
  return samples;
}

function nearestStationAnchor(
  svg: SVGSVGElement,
  stationName: string,
  routePaths: SvgRoutePath[],
): SvgStationAnchor | null {
  const labels = findStationLabelPoints(svg, stationName);
  let best: SvgStationAnchor | null = null;

  for (const label of labels) {
    for (const routePath of routePaths) {
      try {
        const matrix = routePath.matrix;
        for (const { distanceAlong, point } of getRouteSamples(routePath)) {
          const x = point.x * matrix.a + point.y * matrix.c + matrix.e;
          const y = point.x * matrix.b + point.y * matrix.d + matrix.f;
          const distance = Math.hypot(x - label.point.x, y - label.point.y);
          if (
            !best
            || label.score < best.labelScore
            || (label.score === best.labelScore && distance < best.labelDistance)
          ) {
            best = {
              routePath,
              distanceAlong,
              point: { x, y },
              labelPoint: label.point,
              labelScore: label.score,
              labelDistance: distance,
            };
          }
        }
      } catch {
        // Skip paths whose geometry cannot be sampled in this browser.
      }
    }
  }

  if (!best) return null;

  let nearestLength = best.distanceAlong;
  let nearestPoint = best.point;
  let nearestDistance = best.labelDistance;
  const samples = getRouteSamples(best.routePath);
  let radius = best.routePath.length / (samples.length - 1);
  for (let pass = 0; pass < 3; pass += 1) {
    const low = Math.max(0, nearestLength - radius);
    const high = Math.min(best.routePath.length, nearestLength + radius);
    for (let index = 0; index <= 8; index += 1) {
      const distanceAlong = low + (high - low) * index / 8;
      const local = best.routePath.path.getPointAtLength(distanceAlong);
      const mapped = local.matrixTransform(best.routePath.matrix);
      const distance = Math.hypot(mapped.x - best.labelPoint.x, mapped.y - best.labelPoint.y);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestLength = distanceAlong;
        nearestPoint = { x: mapped.x, y: mapped.y };
      }
    }
    radius = (high - low) / 8;
  }

  best.distanceAlong = nearestLength;
  best.point = nearestPoint;
  best.labelDistance = nearestDistance;
  return best;
}

function findRouteSegment(
  svg: SVGSVGElement,
  routeKey: RouteKey,
  fromStation: string,
  toStation: string,
): { traversals: RouteTraversal[]; start: SvgStationAnchor; end: SvgStationAnchor } | null {
  const routePaths = createRoutePaths(svg, routeKey);
  const start = nearestStationAnchor(svg, fromStation, routePaths);
  const end = nearestStationAnchor(svg, toStation, routePaths);
  if (!start || !end) return null;

  const nodes: Array<{ id: string; point: SvgMapPoint }> = [];
  const nodeFor = (point: SvgMapPoint) => {
    const existing = nodes.find((node) => Math.hypot(node.point.x - point.x, node.point.y - point.y) <= 4);
    if (existing) return existing.id;
    const id = `junction-${nodes.length}`;
    nodes.push({ id, point });
    return id;
  };

  routePaths.forEach((routePath) => {
    routePath.startNode = nodeFor(routePath.start);
    routePath.endNode = nodeFor(routePath.end);
  });

  const startId = 'route-start';
  const endId = 'route-end';
  const graph = new Map<string, Array<{ to: string; weight: number; traversal: RouteTraversal }>>();
  const addEdge = (from: string, to: string, traversal: RouteTraversal) => {
    const list = graph.get(from) ?? [];
    list.push({
      to,
      weight: Math.abs(traversal.toLength - traversal.fromLength),
      traversal,
    });
    graph.set(from, list);
  };

  routePaths.forEach((routePath) => {
    const startNode = routePath.startNode!;
    const endNode = routePath.endNode!;
    addEdge(startNode, endNode, { routePath, fromLength: 0, toLength: routePath.length });
    addEdge(endNode, startNode, { routePath, fromLength: routePath.length, toLength: 0 });
  });

  addEdge(startId, start.routePath.startNode!, {
    routePath: start.routePath,
    fromLength: start.distanceAlong,
    toLength: 0,
  });
  addEdge(startId, start.routePath.endNode!, {
    routePath: start.routePath,
    fromLength: start.distanceAlong,
    toLength: start.routePath.length,
  });
  addEdge(start.routePath.startNode!, endId, {
    routePath: start.routePath,
    fromLength: 0,
    toLength: end.distanceAlong,
  });
  addEdge(start.routePath.endNode!, endId, {
    routePath: start.routePath,
    fromLength: start.routePath.length,
    toLength: end.distanceAlong,
  });
  if (start.routePath === end.routePath) {
    addEdge(startId, endId, {
      routePath: start.routePath,
      fromLength: start.distanceAlong,
      toLength: end.distanceAlong,
    });
  }

  const distances = new Map<string, number>([[startId, 0]]);
  const previous = new Map<string, { from: string; traversal: RouteTraversal }>();
  const pending = new Set<string>([...graph.keys(), startId, endId]);
  while (pending.size) {
    let current: string | null = null;
    let currentDistance = Number.POSITIVE_INFINITY;
    pending.forEach((id) => {
      const distance = distances.get(id) ?? Number.POSITIVE_INFINITY;
      if (distance < currentDistance) {
        current = id;
        currentDistance = distance;
      }
    });
    if (!current || current === endId || currentDistance === Number.POSITIVE_INFINITY) break;
    pending.delete(current);
    (graph.get(current) ?? []).forEach((edge) => {
      const nextDistance = currentDistance + edge.weight;
      if (nextDistance < (distances.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        distances.set(edge.to, nextDistance);
        previous.set(edge.to, { from: current!, traversal: edge.traversal });
      }
    });
  }

  if (!previous.has(endId)) return null;
  const traversals: RouteTraversal[] = [];
  let cursor = endId;
  while (cursor !== startId) {
    const step = previous.get(cursor);
    if (!step) return null;
    traversals.push(step.traversal);
    cursor = step.from;
  }
  return {
    traversals: traversals.reverse().filter((item) => Math.abs(item.toLength - item.fromLength) > 0.5),
    start,
    end,
  };
}

function appendRouteSegment(
  svg: SVGSVGElement,
  group: SVGGElement,
  routeKey: RouteKey,
  traversal: RouteTraversal,
) {
  const { routePath, fromLength, toLength } = traversal;
  const start = Math.min(fromLength, toLength);
  const end = Math.max(fromLength, toLength);
  const visibleLength = end - start;
  if (visibleLength <= 0.5) return;

  const highlightedPath = routePath.path.cloneNode(false) as SVGPathElement;
  highlightedPath.removeAttribute('id');
  highlightedPath.removeAttribute('style');
  highlightedPath.setAttribute(
    'transform',
    `matrix(${routePath.matrix.a} ${routePath.matrix.b} ${routePath.matrix.c} ${routePath.matrix.d} ${routePath.matrix.e} ${routePath.matrix.f})`,
  );
  highlightedPath.setAttribute('fill', 'none');
  highlightedPath.setAttribute('stroke', ROUTE_STROKE_COLORS[routeKey]);
  highlightedPath.setAttribute('stroke-width', '5.5');
  highlightedPath.setAttribute('stroke-linecap', 'round');
  highlightedPath.setAttribute('stroke-linejoin', 'round');
  highlightedPath.setAttribute('opacity', '1');
  highlightedPath.setAttribute('data-route-key', routeKey);
  highlightedPath.style.setProperty('--route-glow', ROUTE_STROKE_COLORS[routeKey]);
  if (visibleLength < routePath.length - 0.5) {
    highlightedPath.setAttribute('stroke-dasharray', `${visibleLength} ${Math.max(0.1, routePath.length - visibleLength)}`);
    highlightedPath.setAttribute('stroke-dashoffset', `${-start}`);
  } else {
    highlightedPath.removeAttribute('stroke-dasharray');
    highlightedPath.removeAttribute('stroke-dashoffset');
  }
  group.appendChild(highlightedPath);
}

function appendStationPopup(
  svg: SVGSVGElement,
  group: SVGGElement,
  point: SvgMapPoint,
  stationName: string,
  role: 'START' | 'END',
  color: string,
) {
  const namespace = 'http://www.w3.org/2000/svg';
  const popup = svg.ownerDocument.createElementNS(namespace, 'g');
  popup.setAttribute('pointer-events', 'none');
  popup.setAttribute('aria-label', `${role === 'START' ? 'Starting' : 'Ending'} station: ${stationName}`);

  const title = svg.ownerDocument.createElementNS(namespace, 'title');
  title.textContent = `${role === 'START' ? 'Starting' : 'Ending'} station: ${stationName}`;
  popup.appendChild(title);

  const viewBox = svg.viewBox.baseVal;
  const width = Math.min(170, Math.max(84, stationName.length * 4.6 + 20));
  const height = 31;
  const side = role === 'START'
    ? (point.x < viewBox.width * 0.58 ? 1 : -1)
    : (point.x < viewBox.width * 0.58 ? -1 : 1);
  let x = point.x + (side > 0 ? 12 : -width - 12);
  let y = point.y + (role === 'START' ? -height - 9 : 9);
  x = Math.max(4, Math.min(x, viewBox.width - width - 4));
  y = Math.max(4, Math.min(y, viewBox.height - height - 4));

  const connector = svg.ownerDocument.createElementNS(namespace, 'line');
  connector.setAttribute('x1', `${point.x}`);
  connector.setAttribute('y1', `${point.y}`);
  connector.setAttribute('x2', `${Math.max(x, Math.min(point.x, x + width))}`);
  connector.setAttribute('y2', `${Math.max(y, Math.min(point.y, y + height))}`);
  connector.setAttribute('stroke', color);
  connector.setAttribute('stroke-width', '1.7');
  popup.appendChild(connector);

  const halo = svg.ownerDocument.createElementNS(namespace, 'circle');
  halo.setAttribute('cx', `${point.x}`);
  halo.setAttribute('cy', `${point.y}`);
  halo.setAttribute('r', '7');
  halo.setAttribute('fill', '#ffffff');
  halo.setAttribute('opacity', '0.98');
  popup.appendChild(halo);

  const dot = svg.ownerDocument.createElementNS(namespace, 'circle');
  dot.setAttribute('cx', `${point.x}`);
  dot.setAttribute('cy', `${point.y}`);
  dot.setAttribute('r', '4.7');
  dot.setAttribute('fill', color);
  popup.appendChild(dot);

  const card = svg.ownerDocument.createElementNS(namespace, 'rect');
  card.setAttribute('x', `${x}`);
  card.setAttribute('y', `${y}`);
  card.setAttribute('width', `${width}`);
  card.setAttribute('height', `${height}`);
  card.setAttribute('rx', '5');
  card.setAttribute('fill', '#fff');
  card.setAttribute('stroke', color);
  card.setAttribute('stroke-width', '1.4');
  popup.appendChild(card);

  const tag = svg.ownerDocument.createElementNS(namespace, 'text');
  tag.setAttribute('x', `${x + 7}`);
  tag.setAttribute('y', `${y + 10}`);
  tag.setAttribute('font-family', 'DM Sans, sans-serif');
  tag.setAttribute('font-size', '5.7');
  tag.setAttribute('font-weight', '700');
  tag.setAttribute('letter-spacing', '0.7');
  tag.setAttribute('fill', color);
  tag.textContent = role;
  popup.appendChild(tag);

  const name = svg.ownerDocument.createElementNS(namespace, 'text');
  name.setAttribute('x', `${x + 7}`);
  name.setAttribute('y', `${y + 23}`);
  name.setAttribute('font-family', 'DM Sans, sans-serif');
  name.setAttribute('font-size', '8.5');
  name.setAttribute('font-weight', '700');
  name.setAttribute('fill', '#20202a');
  name.textContent = stationName;
  popup.appendChild(name);

  group.appendChild(popup);
}

const LOCAL_LINES: PlannerLine[] = STATION_CATALOG.flatMap(({ key, stations }) => (
  [{
    key,
    name: ROUTE_NAMES[key],
    stations: stations.map((station) => station.name),
  }]
));

function StationSearchField({
  field,
  value,
  label,
  markerClass,
  placeholder,
  options,
  loading,
  unavailable,
  onChange,
  onSelect,
}: {
  field: 'from' | 'to';
  value: string;
  label: string;
  markerClass: string;
  placeholder: string;
  options: StationOption[];
  loading: boolean;
  unavailable: boolean;
  onChange: (value: string) => void;
  onSelect: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownLayout, setDropdownLayout] = useState<CSSProperties>();
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const autoScrollAttemptedRef = useRef(false);
  const listboxId = `metro-${field}-station-list`;
  const filteredOptions = useMemo(() => {
    const search = normalizeStationName(value);
    const rawSearch = value.trim().toLocaleLowerCase();
    if (!search && !rawSearch) return options;
    const matches = (candidate: string) => (
      (search.length > 0 && normalizeStationName(candidate).includes(search))
      || (rawSearch.length > 0 && candidate.toLocaleLowerCase().includes(rawSearch))
    );
    return options.filter((option) =>
      [option.name, ...option.aliases].some(matches)
      || option.lines.some((line) => matches(STATION_LINE_NAMES[line])),
    );
  }, [options, value]);

  const updateDropdownLayout = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const edge = 12;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.max(120, Math.min(360, rect.width, viewportWidth - edge * 2));
    const left = Math.max(edge, Math.min(rect.left, viewportWidth - width - edge));
    const preferredHeight = Math.min(360, Math.floor(viewportHeight * 0.45));
    const top = rect.bottom + 6;
    const availableBelow = viewportHeight - top - edge;
    if (availableBelow < Math.min(140, preferredHeight) && !autoScrollAttemptedRef.current) {
      autoScrollAttemptedRef.current = true;
      input.scrollIntoView({ block: 'center', behavior: 'smooth' });
      window.requestAnimationFrame(updateDropdownLayout);
      return;
    }
    const maxHeight = Math.max(1, Math.min(preferredHeight, availableBelow));

    setDropdownLayout({ top, left, width, maxHeight });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updateDropdownLayout();
    const handlePageScroll = (event: Event) => {
      if (event.target instanceof Node && dropdownRef.current?.contains(event.target)) return;
      updateDropdownLayout();
    };
    window.addEventListener('resize', updateDropdownLayout);
    window.addEventListener('scroll', handlePageScroll, true);
    return () => {
      window.removeEventListener('resize', updateDropdownLayout);
      window.removeEventListener('scroll', handlePageScroll, true);
    };
  }, [isOpen, updateDropdownLayout]);

  function openDropdown() {
    updateDropdownLayout();
    setIsOpen(true);
  }

  function selectStation(station: string) {
    onChange(station);
    onSelect(station);
    setIsOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => Math.min(index + 1, filteredOptions.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && isOpen && filteredOptions.length > 0) {
      event.preventDefault();
      selectStation(filteredOptions[Math.max(0, Math.min(activeIndex, filteredOptions.length - 1))]!.name);
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  }

  return (
    <div className={`metro-map-planner__field metro-map-planner__field--${field}${isOpen ? ' is-open' : ''}`}>
      <label className="metro-map-planner__field-label" htmlFor={`metro-${field}-station`}>
        <span className={`metro-map-planner__marker ${markerClass}`} aria-hidden="true" />
        {label}
      </label>
      <input
        ref={inputRef}
        id={`metro-${field}-station`}
        type="search"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          onSelect('');
          setActiveIndex(-1);
          if (!isOpen) openDropdown();
        }}
        onFocus={() => {
          autoScrollAttemptedRef.current = false;
          openDropdown();
        }}
        onBlur={() => window.setTimeout(() => setIsOpen(false), 100)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={isOpen && activeIndex >= 0 && filteredOptions.length ? `${listboxId}-${activeIndex}` : undefined}
        autoComplete="off"
        data-testid={`input-metro-${field}`}
      />
      {isOpen && (
        <div
          ref={dropdownRef}
          className="metro-map-planner__station-options"
          id={listboxId}
          role="listbox"
          aria-label={`${label} stations`}
          style={dropdownLayout}
        >
          {loading ? (
            <div className="metro-map-planner__station-message" role="status">Loading Bangkok stations…</div>
          ) : unavailable ? (
            <div className="metro-map-planner__station-message" role="status">Station list is temporarily unavailable.</div>
          ) : filteredOptions.length ? filteredOptions.map((option, index) => (
            <button
              key={normalizeStationName(option.name)}
              id={`${listboxId}-${index}`}
              className="metro-map-planner__station-option"
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={value === option.name}
              onPointerDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectStation(option.name)}
            >
              <span
                className="metro-map-planner__station-name"
                style={{ color: STATION_LINE_LABEL_COLORS[option.lines[0] ?? 'mrt-blue'] }}
              >
                {option.name}
              </span>
              <small>
                {option.lines.map((line) => (
                  <span
                    key={line}
                    className="metro-map-planner__station-line"
                    style={{ color: STATION_LINE_LABEL_COLORS[line] }}
                  >
                    {STATION_LINE_NAMES[line]}
                  </span>
                ))}
              </small>
            </button>
          )) : (
            <div className="metro-map-planner__station-message" role="status">No matching stations.</div>
          )}
        </div>
      )}
    </div>
  );
}

const STATION_LINE_ALIASES: Record<string, RouteKey[]> = {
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

type RouteTransfer = {
  left: RouteKey;
  right: RouteKey;
  leftStation: string;
  rightStation: string;
};

const ROUTE_TRANSFERS: RouteTransfer[] = [
  { left: 'bts-sukhumvit', right: 'bts-silom', leftStation: 'Siam', rightStation: 'Siam' },
  { left: 'bts-sukhumvit', right: 'mrt-blue', leftStation: 'Asok', rightStation: 'Sukhumvit' },
  { left: 'bts-sukhumvit', right: 'mrt-blue', leftStation: 'Mo Chit', rightStation: 'Chatuchak Park' },
  { left: 'bts-sukhumvit', right: 'mrt-blue', leftStation: 'Ha Yaek Lat Phrao', rightStation: 'Phahon Yothin' },
  { left: 'bts-silom', right: 'mrt-blue', leftStation: 'Sala Daeng', rightStation: 'Si Lom' },
  { left: 'bts-silom', right: 'bts-gold', leftStation: 'Krung Thon Buri', rightStation: 'Krung Thon Buri' },
  { left: 'bts-silom', right: 'brt-bangkok', leftStation: 'Chong Nonsi', rightStation: 'Sathon' },
  { left: 'bts-sukhumvit', right: 'arl', leftStation: 'Phaya Thai', rightStation: 'Phaya Thai' },
  { left: 'arl', right: 'mrt-blue', leftStation: 'Makkasan', rightStation: 'Phetchaburi' },
  { left: 'mrt-blue', right: 'mrt-purple', leftStation: 'Tao Poon', rightStation: 'Tao Poon' },
  { left: 'mrt-blue', right: 'mrt-yellow', leftStation: 'Lat Phrao', rightStation: 'Lat Phrao' },
  { left: 'bts-sukhumvit', right: 'mrt-yellow', leftStation: 'Samrong', rightStation: 'Samrong' },
  { left: 'bts-sukhumvit', right: 'mrt-pink', leftStation: 'Wat Phra Sri Mahathat', rightStation: 'Wat Phra Sri Mahathat' },
  { left: 'mrt-purple', right: 'mrt-pink', leftStation: 'Nonthaburi Civic Center', rightStation: 'Nonthaburi Civic Center' },
  { left: 'mrt-blue', right: 'srt-dark-red', leftStation: 'Bang Sue', rightStation: 'Krung Thep Aphiwat' },
  { left: 'srt-dark-red', right: 'srt-light-red', leftStation: 'Krung Thep Aphiwat', rightStation: 'Krung Thep Aphiwat' },
];

function translate(locale: string, source: string) {
  const metroCopy = metroFieldTranslations[locale as keyof typeof metroFieldTranslations]?.[source];
  return metroCopy ?? getStaticTranslation(locale as keyof typeof metroFieldTranslations, source);
}

function normalizeStationName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function routeKeyForLine(id: string, name: string): RouteKey | null {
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

function resolveStationLines(stationName: string, lines: PlannerLine[]): RouteKey[] {
  const normalized = normalizeStationName(stationName);
  if (!normalized) return [];
  const direct = lines
    .filter((line) => line.stations.some((station) => normalizeStationName(station) === normalized))
    .map((line) => line.key);
  const aliases = STATION_LINE_ALIASES[normalized] ?? [];
  return [...new Set([...direct, ...aliases])];
}

function findLinePath(fromKeys: RouteKey[], toKeys: RouteKey[]): RouteKey[] {
  const destinationKeys = new Set(toKeys);
  const queue = fromKeys.map((key) => [key]);
  const visited = new Set<RouteKey>();

  while (queue.length) {
    const path = queue.shift();
    if (!path) break;
    const current = path[path.length - 1];
    if (destinationKeys.has(current)) return path;
    if (visited.has(current)) continue;
    visited.add(current);

    for (const transfer of ROUTE_TRANSFERS) {
      const next = transfer.left === current
        ? transfer.right
        : transfer.right === current
          ? transfer.left
          : null;
      if (next && !visited.has(next) && !path.includes(next)) queue.push([...path, next]);
    }
  }
  return [];
}

function findRouteCandidates(
  fromStation: string,
  toStation: string,
  lines: PlannerLine[],
): RouteKey[][] {
  const fromLines = resolveStationLines(fromStation, lines);
  const toLines = resolveStationLines(toStation, lines);
  if (!fromLines.length || !toLines.length) return [];

  const candidates: RouteKey[][] = fromLines
    .filter((key) => toLines.includes(key))
    .map((key) => [key]);
  const connectedPath = findLinePath(fromLines, toLines);
  if (
    connectedPath.length
    && !candidates.some((candidate) => candidate.length === connectedPath.length
      && candidate.every((key, index) => key === connectedPath[index]))
  ) {
    candidates.push(connectedPath);
  }
  return candidates;
}

type RouteLeg = { key: RouteKey; fromStation: string; toStation: string };

function buildRouteLegs(routeKeys: RouteKey[], fromStation: string, toStation: string): RouteLeg[] {
  if (!routeKeys.length) return [];
  const legs: RouteLeg[] = [];
  let currentStation = fromStation;

  routeKeys.forEach((key, index) => {
    if (index === routeKeys.length - 1) {
      legs.push({ key, fromStation: currentStation, toStation });
      return;
    }

    const nextKey = routeKeys[index + 1]!;
    const transfer = ROUTE_TRANSFERS.find((candidate) =>
      (candidate.left === key && candidate.right === nextKey)
      || (candidate.left === nextKey && candidate.right === key),
    );
    if (!transfer) return;

    const stationOnCurrentLine = transfer.left === key ? transfer.leftStation : transfer.rightStation;
    currentStation = transfer.left === nextKey ? transfer.leftStation : transfer.rightStation;
    legs.push({ key, fromStation: legs.length ? currentStation : fromStation, toStation: stationOnCurrentLine });
    currentStation = transfer.left === nextKey ? transfer.leftStation : transfer.rightStation;
  });

  return legs.length === routeKeys.length ? legs : [];
}

type ResolvedRouteCandidate = {
  keys: RouteKey[];
  legs: RouteLeg[];
  results: Array<{
    key: RouteKey;
    result: NonNullable<ReturnType<typeof findRouteSegment>>;
  }>;
};

function findRenderableRoute(
  svg: SVGSVGElement,
  candidates: RouteKey[][],
  fromStation: string,
  toStation: string,
): ResolvedRouteCandidate | null {
  for (const keys of candidates) {
    const legs = buildRouteLegs(keys, fromStation, toStation);
    const results = legs.map((leg) => ({
      key: leg.key,
      result: findRouteSegment(svg, leg.key, leg.fromStation, leg.toStation),
    }));
    if (!legs.length || results.some(({ result }) => !result || !result.traversals.length)) continue;
    return {
      keys,
      legs,
      results: results.map(({ key, result }) => ({ key, result: result! })),
    };
  }
  return null;
}

function panWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
  const amount = event.shiftKey ? 150 : 65;
  const delta: Record<string, [number, number]> = {
    ArrowLeft: [-amount, 0],
    ArrowRight: [amount, 0],
    ArrowUp: [0, -amount],
    ArrowDown: [0, amount],
  };
  const direction = delta[event.key];
  if (!direction) return;
  event.preventDefault();
  event.currentTarget.scrollBy({
    left: direction[0],
    top: direction[1],
    behavior: 'smooth',
  });
}

export function MetroMapPlanner() {
  const { locale } = useLanguage();
  const t = (source: string) => translate(locale, source);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedFrom, setSelectedFrom] = useState('');
  const [selectedTo, setSelectedTo] = useState('');
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [renderedMap, setRenderedMap] = useState(() => ({
    svgMarkup: mapSourceMarkup,
    routeKeys: [] as RouteKey[],
  }));
  const cachedLineCatalog = useMemo(readCachedMetroLines, []);
  const metroLinesQuery = useGetMetroLines({
    query: {
      queryKey: getGetMetroLinesQueryKey(),
      initialData: cachedLineCatalog,
      initialDataUpdatedAt: cachedLineCatalog ? 0 : undefined,
      staleTime: 15 * 60 * 1000,
      refetchOnMount: 'always',
      retry: 1,
    },
  });
  const viewportRef = useRef<HTMLDivElement>(null);
  const artworkRef = useRef<HTMLDivElement>(null);
  const zoomAnchorRef = useRef<{ x: number; y: number; focusX: number; focusY: number } | null>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; left: number; top: number } | null>(null);
  const mapPointersRef = useRef(new Map<number, MapPoint>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!metroLinesQuery.data) return;
    try {
      localStorage.setItem(METRO_LINES_CACHE_KEY, JSON.stringify(metroLinesQuery.data));
    } catch {
      // Keep the fetched station list usable when browser storage is unavailable.
    }
  }, [metroLinesQuery.data]);

  const mapLines = useMemo(() => {
    const dynamicLines = (metroLinesQuery.data?.lines ?? []).flatMap((line): PlannerLine[] => {
      const key = routeKeyForLine(line.id, line.name);
      return key ? [{ key, name: ROUTE_NAMES[key], stations: line.stations.map((station) => station.name) }] : [];
    });
    const linesByKey = new Map<RouteKey, PlannerLine>();
    LOCAL_LINES.forEach((line) => linesByKey.set(line.key, line));
    dynamicLines.forEach((line) => {
      const existing = linesByKey.get(line.key);
      if (!existing) {
        linesByKey.set(line.key, line);
        return;
      }
      const knownStations = new Set(existing.stations.map(normalizeStationName));
      const stations = [...existing.stations];
      line.stations.forEach((station) => {
        const normalized = normalizeStationName(station);
        if (normalized && !knownStations.has(normalized)) {
          knownStations.add(normalized);
          stations.push(station);
        }
      });
      linesByKey.set(line.key, { ...existing, stations });
    });
    return [...linesByKey.values()];
  }, [metroLinesQuery.data?.lines]);

  const stationOptions = useMemo(() => {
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
  }, [mapLines]);

  const routeCandidates = useMemo(
    () => findRouteCandidates(selectedFrom, selectedTo, mapLines),
    [mapLines, selectedFrom, selectedTo],
  );

  useLayoutEffect(() => {
    const svg = artworkRef.current?.querySelector('svg');
    if (!svg) return;

    svg.querySelector('g[data-selected-route-segments]')?.remove();
    svg.querySelector('g[data-route-endpoint-markers]')?.remove();
    const source = mapSourceMarkup;
    const closingTag = source.toLowerCase().lastIndexOf('</svg>');
    const reset = () => setRenderedMap((current) => (
      current.svgMarkup === source && current.routeKeys.length === 0
        ? current
        : { svgMarkup: source, routeKeys: [] }
    ));
    if (!selectedFrom.trim() || !selectedTo.trim() || !routeCandidates.length || closingTag < 0) {
      reset();
      return;
    }

    const selectedRoute = findRenderableRoute(svg, routeCandidates, selectedFrom, selectedTo);
    if (!selectedRoute) {
      reset();
      return;
    }

    const routeGroup = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    routeGroup.setAttribute('data-selected-route-segments', 'true');
    routeGroup.setAttribute('aria-label', `Selected route from ${selectedFrom} to ${selectedTo}`);
    selectedRoute.results.forEach(({ key, result }) => result.traversals.forEach((traversal) =>
      appendRouteSegment(svg, routeGroup, key, traversal),
    ));

    const markerGroup = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    markerGroup.setAttribute('data-route-endpoint-markers', 'true');
    markerGroup.setAttribute('aria-label', `Route from ${selectedFrom} to ${selectedTo}`);
    const firstResult = selectedRoute.results[0]!;
    const lastResult = selectedRoute.results[selectedRoute.results.length - 1]!;
    appendStationPopup(svg, markerGroup, firstResult.result.start.point, selectedFrom, 'START', ROUTE_STROKE_COLORS[selectedRoute.legs[0]!.key]);
    appendStationPopup(svg, markerGroup, lastResult.result.end.point, selectedTo, 'END', ROUTE_STROKE_COLORS[selectedRoute.legs[selectedRoute.legs.length - 1]!.key]);

    const serializer = new XMLSerializer();
    const overlays = `${serializer.serializeToString(routeGroup)}${serializer.serializeToString(markerGroup)}`;
    setRenderedMap({
      svgMarkup: `${source.slice(0, closingTag)}${overlays}${source.slice(closingTag)}`,
      routeKeys: selectedRoute.keys,
    });
  }, [routeCandidates, selectedFrom, selectedTo]);

  const changeZoom = (nextZoom: number, focus?: { clientX: number; clientY: number }) => {
    const viewport = viewportRef.current;
    if (viewport) {
      const rect = viewport.getBoundingClientRect();
      const focusX = focus
        ? Math.max(0, Math.min(viewport.clientWidth, focus.clientX - rect.left))
        : viewport.clientWidth / 2;
      const focusY = focus
        ? Math.max(0, Math.min(viewport.clientHeight, focus.clientY - rect.top))
        : viewport.clientHeight / 2;
      zoomAnchorRef.current = {
        x: (viewport.scrollLeft + focusX) / viewport.scrollWidth,
        y: (viewport.scrollTop + focusY) / viewport.scrollHeight,
        focusX,
        focusY,
      };
    }
    setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100)));
  };

  useEffect(() => {
    const viewport = viewportRef.current;
    const anchor = zoomAnchorRef.current;
    if (!viewport || !anchor) return undefined;

    const frame = window.requestAnimationFrame(() => {
      viewport.scrollLeft = anchor.x * viewport.scrollWidth - anchor.focusX;
      viewport.scrollTop = anchor.y * viewport.scrollHeight - anchor.focusY;
      zoomAnchorRef.current = null;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [zoom]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const handleWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const direction = event.deltaY < 0 ? 1 : -1;
      changeZoom(zoom + direction * ZOOM_STEP, {
        clientX: event.clientX,
        clientY: event.clientY,
      });
    };
    const preventPinchPageZoom = (event: Event) => {
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
    };
    const preventMultiTouchPageZoom = (event: globalThis.TouchEvent) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    viewport.addEventListener('touchmove', preventMultiTouchPageZoom, { passive: false });
    viewport.addEventListener('gesturestart', preventPinchPageZoom, { passive: false });
    viewport.addEventListener('gesturechange', preventPinchPageZoom, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
      viewport.removeEventListener('touchmove', preventMultiTouchPageZoom);
      viewport.removeEventListener('gesturestart', preventPinchPageZoom);
      viewport.removeEventListener('gesturechange', preventPinchPageZoom);
    };
  }, [zoom]);

  const startMapPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const viewport = event.currentTarget;
    viewport.setPointerCapture(event.pointerId);
    mapPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (mapPointersRef.current.size >= 2) {
      const [first, second] = [...mapPointersRef.current.values()];
      if (first && second) {
        pinchRef.current = {
          distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          zoom,
        };
      }
      dragRef.current = null;
      return;
    }

    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
  };

  const moveMapPointer = (event: PointerEvent<HTMLDivElement>) => {
    const pointers = mapPointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2) {
      const [first, second] = [...pointers.values()];
      const pinch = pinchRef.current;
      if (!first || !second || !pinch) return;
      const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
      changeZoom(pinch.zoom * (distance / pinch.distance), {
        clientX: (first.x + second.x) / 2,
        clientY: (first.y + second.y) / 2,
      });
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.scrollLeft = drag.left - (event.clientX - drag.x);
    event.currentTarget.scrollTop = drag.top - (event.clientY - drag.y);
  };

  const endMapPointer = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = event.currentTarget;
    mapPointersRef.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }

    const remaining = [...mapPointersRef.current.entries()];
    if (remaining.length >= 2) {
      const [first, second] = remaining.map(([, point]) => point);
      if (first && second) {
        pinchRef.current = {
          distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          zoom,
        };
      }
      dragRef.current = null;
    } else if (remaining.length === 1) {
      pinchRef.current = null;
      const [pointerId, point] = remaining[0]!;
      dragRef.current = {
        pointerId,
        x: point.x,
        y: point.y,
        left: viewport.scrollLeft,
        top: viewport.scrollTop,
      };
    } else {
      dragRef.current = null;
      pinchRef.current = null;
    }
  };

  const stageWidth = `${Math.max(100, zoom * 100)}%`;
  const imageWidth = `${Math.min(100, zoom * 100)}%`;

  return (
    <section className="metro-map-planner" aria-label={t('Bangkok rail network')}>
      <form className="metro-map-planner__search" onSubmit={(event) => event.preventDefault()}>
        <StationSearchField
          field="from"
          value={from}
          label={t('From')}
          markerClass="metro-map-planner__marker--from"
          placeholder={t('Search a station')}
          options={stationOptions}
          loading={metroLinesQuery.isPending && !metroLinesQuery.data}
          unavailable={metroLinesQuery.isError && !metroLinesQuery.data}
          onChange={setFrom}
          onSelect={setSelectedFrom}
        />
        <div className="metro-map-planner__connector" aria-hidden="true" />
        <StationSearchField
          field="to"
          value={to}
          label={t('To')}
          markerClass="metro-map-planner__marker--to"
          placeholder={t('Search a station')}
          options={stationOptions}
          loading={metroLinesQuery.isPending && !metroLinesQuery.data}
          unavailable={metroLinesQuery.isError && !metroLinesQuery.data}
          onChange={setTo}
          onSelect={setSelectedTo}
        />
      </form>

      <div className="metro-map-planner__map-area">
        <div className="metro-map__intro">
          <div className="metro-map__intro-copy">
            <h2>{t('Bangkok rail network')}</h2>
          </div>
          <div className="metro-map-planner__zoom" role="group" aria-label={t('Map zoom controls')}>
            <button
              type="button"
              aria-label={t('Zoom out')}
              title={t('Zoom out')}
              onClick={() => changeZoom(zoom - ZOOM_STEP)}
              disabled={zoom <= MIN_ZOOM}
              data-testid="button-metro-zoom-out"
            >
              <Minus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('Zoom in')}
              title={t('Zoom in')}
              onClick={() => changeZoom(zoom + ZOOM_STEP)}
              disabled={zoom >= MAX_ZOOM}
              data-testid="button-metro-zoom-in"
            >
              <Plus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="metro-map-planner__label-zoom"
              aria-label={t('Read station labels')}
              title={t('Read station labels')}
              onClick={() => changeZoom(4)}
              data-testid="button-metro-label-zoom"
            >
              <ZoomIn size={16} aria-hidden="true" />
              <span>{t('Read station labels')}</span>
            </button>
            <output className="metro-map-planner__zoom-level" aria-live="polite">
              {Math.round(zoom * 100)}%
            </output>
            <button
              type="button"
              aria-label={t('Reset zoom')}
              title={t('Reset zoom')}
              onClick={() => changeZoom(DEFAULT_ZOOM)}
              disabled={zoom === DEFAULT_ZOOM}
              data-testid="button-metro-zoom-reset"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        {from.trim() && to.trim() && (
          <p className="metro-map-planner__route-status" role="status" aria-live="polite" data-testid="status-metro-route">
            {renderedMap.routeKeys.length
              ? `${t('Highlighted rail route')}: ${renderedMap.routeKeys.map((key) => ROUTE_NAMES[key]).join(' → ')}`
              : t('Choose station names from the suggestions to highlight a connected route.')}
          </p>
        )}
        <div
          ref={viewportRef}
          className="metro-map-planner__viewport"
          role="region"
          aria-label={t('Bangkok rail network map with color-coded lines and stations.')}
          tabIndex={0}
          onKeyDown={panWithKeyboard}
          onPointerDown={startMapPointer}
          onPointerMove={moveMapPointer}
          onPointerUp={endMapPointer}
          onPointerCancel={endMapPointer}
          data-testid="region-metro-map"
        >
          <div className="metro-map__stage" style={{ width: stageWidth }}>
            <div
              ref={artworkRef}
              className="metro-map__artwork"
              style={{ width: imageWidth }}
              role="img"
              aria-label={t('Bangkok rail network map with color-coded lines and stations.')}
              data-active-lines={renderedMap.routeKeys.length
                ? renderedMap.routeKeys.join(' ')
                : undefined}
              data-all-stations-visible={zoom >= 2.5 ? 'true' : 'false'}
              data-zoom-large={zoom >= 2.5 ? 'true' : undefined}
              data-no-translate="true"
              data-testid="image-bangkok-transit-network"
              dangerouslySetInnerHTML={{ __html: renderedMap.svgMarkup }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
