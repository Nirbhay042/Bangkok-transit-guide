const RIVER_LABEL_PATTERN = /(?:(?:chao\s+phraya|tha\s+chin)\s+river|\bkhlong\s+(?:phadung|saen\s+saep)|\bkrung\s+kasem|คลองผดุงกรุงเกษม|คลองแสนแสบ)/i;
const NETWORK_TITLE_LABEL = 'bangkok metropolitan rapid transit network';
const RIVER_STROKE = '#bae6fa';
const SOUTHERN_PURPLE_BRANCH = {
  stroke: '#813d97',
  width: 4.252,
  startX: 307.5352,
  startY: 371.3449,
  pathStart: 'M0 0V-274.634',
};
const ORANGE_LINE_STROKE = '#f5821f';
const ORANGE_LINE_LABELS = new Set([
  'Charan Sanit Wong',
  'จรัญสนิทวงศ์',
  'Phran Nok',
  'พรานนก',
  'Sanam Luang',
  'สนามหลวง',
  'Democracy Monument',
  'อนุสาวรีย์',
  'ประชาธิปไตย',
  'Lan Luang',
  'หลานหลวง',
  'Din Daeng',
  'ดินแดง',
  'Pratunam',
  'ประตูนํ้า',
  'Pracha',
  'ประชา',
  'Songkhro',
  'สงเคราะห์',
  'MRTA',
  'รฟม.',
  'Ram Khamhaeng 12',
  'รามคําแหง 12',
  'Ram Khamhaeng U',
  'ม.รามคําแหง',
  'SAT',
  'กกท.',
  'Ram Kham. 40',
  'รามฯ 40',
  'Sri Burapha',
  'ศรีบูรพา',
  'Khlong Ban Ma',
  'คลองบ้านม้า',
  'Sammakorn',
  'สัมมากร',
  'Nom Klao',
  'น้อมเกล้า',
  'Rat Phatthana',
  'ราษฎร์พัฒนา',
  'Min Phatthana',
  'มีนพัฒนา',
  'Kheha Ramkhamhaeng',
  'เคหะรามคําแหง',
  'Yaek Rom Klao',
  'แยกร่มเกล้า',
].map((label) => label.toLocaleLowerCase()));
const SOUTHERN_PURPLE_EXTENSION_LABELS = new Set([
  'ดาวคะนอง',
  'Dao Khanong',
  'บางปะแก้ว',
  'Bang Pakaeo',
  'บางปะกอก',
  'Bang Pakok',
  'แยกประชาอุทิศ',
  'Yaek Pracha-Uthit',
  'ราษฎร์บูรณะ',
  'Rat Burana',
  'พระประแดง',
  'Phra Pradaeng',
  'ครุใน',
  'Khru Nai',
].map((label) => label.toLocaleLowerCase()));
const SOUTHERN_PURPLE_EXTENSION_BADGE_LABELS = new Set([
  'pp',
  '27',
  '28',
  '29',
  '30',
  '31',
  '32',
  '33',
]);

type LabelBounds = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

function parseSvg(source: string): XMLDocument {
  const document = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (document.querySelector('parsererror')) {
    throw new Error('Transit map SVG could not be parsed.');
  }
  return document;
}

function labelBounds(element: Element): LabelBounds | null {
  const bounds = ['data-map-x0', 'data-map-y0', 'data-map-x1', 'data-map-y1']
    .map((attribute) => Number(element.getAttribute(attribute)));
  if (!bounds.every(Number.isFinite)) return null;
  return { x0: bounds[0]!, y0: bounds[1]!, x1: bounds[2]!, y1: bounds[3]! };
}

function labelCenter(bounds: LabelBounds) {
  return { x: (bounds.x0 + bounds.x1) / 2, y: (bounds.y0 + bounds.y1) / 2 };
}

function normalizeMapLabel(value: string) {
  return value.replace(/\s+/g, ' ').trim().toLocaleLowerCase();
}

function transformOrigin(element: Element): { x: number; y: number } | null {
  const matrix = element.getAttribute('transform')?.match(/matrix\(\s*([^)]*)\s*\)/i);
  const values = matrix?.[1]?.trim().split(/[,\s]+/).map(Number);
  if (!values || values.length !== 6 || !values.every(Number.isFinite)) return null;
  const [a, b, c, d, e, f] = values as [number, number, number, number, number, number];
  const x = Number(element.getAttribute('x') ?? 0);
  const y = Number(element.getAttribute('y') ?? 0);
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

function isInsideBounds(point: { x: number; y: number }, bounds: LabelBounds) {
  const tolerance = 1;
  return point.x >= bounds.x0 - tolerance
    && point.x <= bounds.x1 + tolerance
    && point.y >= bounds.y0 - tolerance
    && point.y <= bounds.y1 + tolerance;
}

function isParliamentToKhruNaiBranch(path: Element) {
  if ((path.getAttribute('stroke') ?? '').toLowerCase() !== SOUTHERN_PURPLE_BRANCH.stroke) {
    return false;
  }
  if (Math.abs(Number(path.getAttribute('stroke-width')) - SOUTHERN_PURPLE_BRANCH.width) > 0.01) {
    return false;
  }
  const origin = transformOrigin(path);
  return origin !== null
    && Math.abs(origin.x - SOUTHERN_PURPLE_BRANCH.startX) < 0.01
    && Math.abs(origin.y - SOUTHERN_PURPLE_BRANCH.startY) < 0.01
    && (path.getAttribute('d') ?? '').startsWith(SOUTHERN_PURPLE_BRANCH.pathStart);
}

function pathGeometryKey(path: Element) {
  return `${path.getAttribute('transform') ?? ''}\u0000${path.getAttribute('d') ?? ''}`;
}

function isRiverStroke(path: Element) {
  return (path.getAttribute('stroke') ?? '').toLowerCase() === RIVER_STROKE;
}

function isOrangeLinePath(path: Element) {
  return (path.getAttribute('stroke') ?? '').toLowerCase() === ORANGE_LINE_STROKE
    && Math.abs(Number(path.getAttribute('stroke-width')) - SOUTHERN_PURPLE_BRANCH.width) < 0.01;
}

function isOrangeLineStationMarker(path: Element) {
  return (path.getAttribute('fill') ?? '').toLowerCase() === ORANGE_LINE_STROKE
    && (path.getAttribute('d') ?? '').length >= 140;
}

function isSouthernPurpleExtensionStationMarker(
  path: Element,
  badgeCenters: Array<{ x: number; y: number }>,
) {
  if ((path.getAttribute('fill') ?? '').toLowerCase() !== SOUTHERN_PURPLE_BRANCH.stroke) return false;
  if ((path.getAttribute('d') ?? '').length < 140) return false;
  const origin = transformOrigin(path);
  return origin !== null && badgeCenters.some(
    (center) => Math.hypot(origin.x - center.x, origin.y - center.y) <= 12,
  );
}

export function prepareMetroMapWithoutExcludedFeatures(
  mapSvgSource: string,
  copyTextSvgSource: string,
): { mapSvg: string; copyTextSvg: string } {
  const mapDocument = parseSvg(mapSvgSource);
  const copyTextDocument = parseSvg(copyTextSvgSource);
  const riverLabels = Array.from(copyTextDocument.querySelectorAll('[data-map-copy]'))
    .filter((element) => RIVER_LABEL_PATTERN.test(element.getAttribute('data-map-copy') ?? ''));
  const riverLabelBounds = riverLabels
    .map(labelBounds)
    .filter((bounds): bounds is LabelBounds => bounds !== null);

  riverLabels.forEach((label) => label.remove());

  const networkTitleLabels = Array.from(copyTextDocument.querySelectorAll('[data-map-copy]'))
    .filter((element) => normalizeMapLabel(element.getAttribute('data-map-copy') ?? '') === NETWORK_TITLE_LABEL);
  const networkTitleBounds = networkTitleLabels
    .map(labelBounds)
    .filter((bounds): bounds is LabelBounds => bounds !== null);
  networkTitleLabels.forEach((label) => label.remove());

  const copyLabels = Array.from(copyTextDocument.querySelectorAll('[data-map-copy]'));
  const southernPurpleStationNameLabels = copyLabels.filter((element) =>
    SOUTHERN_PURPLE_EXTENSION_LABELS.has(normalizeMapLabel(element.getAttribute('data-map-copy') ?? '')),
  );
  const southernPurpleStationCenters = southernPurpleStationNameLabels
    .map(labelBounds)
    .filter((bounds): bounds is LabelBounds => bounds !== null)
    .map(labelCenter);
  const southernPurpleBadgeLabels = copyLabels.filter((element) => {
    const label = normalizeMapLabel(element.getAttribute('data-map-copy') ?? '');
    if (!SOUTHERN_PURPLE_EXTENSION_BADGE_LABELS.has(label)) return false;
    const bounds = labelBounds(element);
    if (!bounds) return false;
    const center = labelCenter(bounds);
    return southernPurpleStationCenters.some(
      (point) => Math.hypot(point.x - center.x, point.y - center.y) <= 24,
    );
  });
  const southernPurpleStationLabels = [...southernPurpleStationNameLabels, ...southernPurpleBadgeLabels];
  const southernPurpleLabelBounds = southernPurpleStationLabels
    .map(labelBounds)
    .filter((bounds): bounds is LabelBounds => bounds !== null);
  const southernPurpleBadgeCenters = southernPurpleBadgeLabels
    .map(labelBounds)
    .filter((bounds): bounds is LabelBounds => bounds !== null)
    .map(labelCenter);
  southernPurpleStationLabels.forEach((label) => label.remove());

  const orangeCodeLabels = copyLabels.filter(
    (element) => normalizeMapLabel(element.getAttribute('data-map-copy') ?? '') === 'or',
  );
  const orangeCodeCenters = orangeCodeLabels
    .map(labelBounds)
    .filter((bounds): bounds is LabelBounds => bounds !== null)
    .map(labelCenter);
  const orangeLabels = copyLabels.filter((element) => {
    const label = normalizeMapLabel(element.getAttribute('data-map-copy') ?? '');
    if (ORANGE_LINE_LABELS.has(label) || label === 'or') return true;
    if (!/^\d{1,2}$/.test(label)) return false;
    const bounds = labelBounds(element);
    if (!bounds) return false;
    const center = labelCenter(bounds);
    return orangeCodeCenters.some(
      (point) => Math.hypot(point.x - center.x, point.y - center.y) < 5,
    );
  });
  const orangeLabelBounds = orangeLabels
    .map(labelBounds)
    .filter((bounds): bounds is LabelBounds => bounds !== null);
  orangeLabels.forEach((label) => label.remove());

  const mapPaths = Array.from(mapDocument.querySelectorAll('path'));
  const excludedPathGeometry = new Set(
    mapPaths
      .filter((path) => isRiverStroke(path)
        || isParliamentToKhruNaiBranch(path)
        || isOrangeLinePath(path)
        || isOrangeLineStationMarker(path)
        || isSouthernPurpleExtensionStationMarker(path, southernPurpleBadgeCenters))
      .map(pathGeometryKey),
  );
  mapPaths.forEach((path) => {
    if (excludedPathGeometry.has(pathGeometryKey(path))) path.remove();
  });

  const excludedLabelBounds = [
    ...riverLabelBounds,
    ...networkTitleBounds,
    ...southernPurpleLabelBounds,
    ...orangeLabelBounds,
  ];
  mapDocument.querySelectorAll('use[data-text]').forEach((glyph) => {
    const point = transformOrigin(glyph);
    if (point && excludedLabelBounds.some((bounds) => isInsideBounds(point, bounds))) glyph.remove();
  });

  return {
    mapSvg: new XMLSerializer().serializeToString(mapDocument.documentElement),
    copyTextSvg: new XMLSerializer().serializeToString(copyTextDocument.documentElement),
  };
}
