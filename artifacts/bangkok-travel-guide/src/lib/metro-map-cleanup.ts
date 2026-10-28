type MapLabelBox = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

const ENGLISH_LABELS_TO_REMOVE = new Set([
  'wat sai',
  'wat singh',
  'bang bon',
  'rang sakae',
  'rang pho',
  'sam yaek',
  'phrom dan',
  'thung si thong',
  'bang nam chuet',
  'khok khwai',
  'ban khom',
  'khlong chak',
  'nikhom rotfai mahachai',
  'chom thong',
  'khlong ton sai',
  'sam sen',
  'urupong',
  'yommarat',
  'ramathibodhi hospital',
  'sala ya',
  'bang ramat',
  'thon buri',
  'charan sanit wong',
  'chao phraya river',
  'tha chin river',
  'phawana',
  'chok chai 4',
  'lat phrao 71',
  'lat phrao 83',
  'mahat thai',
  'lat phrao 101',
  'bang kapi',
  'yaek lam sali',
  'si kritha',
  'kalantan',
  'si nut',
  'srinagarindra 38',
  'suan luang rama ix',
  'si udom',
  'si iam',
  'si la salle',
  'si bearing',
  'si dan',
  'si thepha',
  'thipphawan',
  'parliament house',
  'si yan',
  'vajira hospital',
  'national library',
  'bang khun phrom',
  'phan fa lilat',
  'memorial bridge',
  'memorial br',
  'somdech phra pinklao',
  'bang pakaeo',
  'bang pakok',
  'yaek pracha uthit',
  'rat burana',
  'phra pradaeng',
  'khru nai',
  'bangkok',
  'srt northern line northeastern line',
  'srt eastern line',
  'southern line',
  'srt mae klong line',
]);

const THAI_LABELS_TO_REMOVE = new Set([
  'วัดสิงห์',
  'วัดไทร',
  'บางบอน',
  'รางสะแก',
  'รางโพธิ์',
  'สามแยก',
  'พรมแดน',
  'ทุ่งสีทอง',
  'บางน้ำจืด',
  'คอกควาย',
  'บ้านขอม',
  'คลองจาก',
  'นิคมรถไฟมหาชัย',
  'จอมทอง',
  'คลองต้นไทร',
  'สามเสน',
  'อุรุพงษ์',
  'ยมราช',
  'โรงพยาบาลรามาธิบดี',
  'ศาลายา',
  'บางระมาด',
  'ธนบุรี',
  'จรัญสนิทวงศ์',
  'แม่นํ้าเจ้าพระยา',
  'แม่นํ้าท่าจีน',
  'ภาวนา',
  'โชคชัย 4',
  'ลาดพร้าว 71',
  'ลาดพร้าว 83',
  'มหาดไทย',
  'ลาดพร้าว 101',
  'บางกะปิ',
  'แยกลําสาลี',
  'ศรีกรีฑา',
  'กลันตัน',
  'ศรีนุช',
  'ศรีนครินทร์ 38',
  'สวนหลวง ร.9',
  'ศรีอุดม',
  'ศรีเอี่ยม',
  'ศรีลาซาล',
  'ศรีแบริ่ง',
  'ศรีด่าน',
  'ศรีเทพา',
  'ทิพวัล',
  'รัฐสภา',
  'ศรีย่าน',
  'วชิรพยาบาล',
  'หอสมุดแห่งชาติ',
  'บางขุนพรหม',
  'ผ่านฟ้าลีลาศ',
  'สะพานพุทธฯ',
  'สมเด็จพระปิ่นเกล้า',
  'บางปะแก้ว',
  'บางปะกอก',
  'แยกประชาอุทิศ',
  'ราษฎร์บูรณะ',
  'พระประแดง',
  'ครุใน',
  'กรุงเทพฯ',
  'ชุมทางบางซื่อ',
  'รถไฟ สายเหนือ สายตะวันออกเฉียงเหนือ',
  'รถไฟ สายตะวันออก',
  'สายใต้',
  'รถไฟ สายแม่กลอง',
]);

const REMOVED_LINE_COLORS = new Set(['#f16278', '#f0493e', '#961a4b', '#fbdd03']);
const RAIL_TRACK_COLOR = '#a41e2b';
const RIVER_COLOR = '#bae6fa';
const PURPLE_LINE_COLOR = '#813d97';
const PURPLE_SOUTH_BRANCH_START = { x: 307.5352, y: 371.3449 };
const PURPLE_SOUTH_BRANCH_MARKERS = {
  minX: 308.8,
  maxX: 403.3,
  minY: 400,
  maxY: 754,
};
const PURPLE_BRANCH_LABEL_BOX = {
  x0: 300,
  y0: 390,
  x1: 410,
  y1: 760,
};
const AIRPORT_LINK_SEGMENTS = [
  { x: 806.7889, y: 456.3568 },
  { x: 676.04, y: 456.3568 },
];

function normalizeText(value: string) {
  return value.normalize('NFC').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeEnglish(value: string) {
  return normalizeText(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function englishSuffix(value: string) {
  let lastThaiIndex = -1;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0x0e00 && code <= 0x0e7f) lastThaiIndex = index;
  }
  return lastThaiIndex >= 0 ? value.slice(lastThaiIndex + 1).trim() : value.trim();
}

function labelBox(element: Element): MapLabelBox | null {
  const x0 = Number(element.getAttribute('data-map-x0'));
  const y0 = Number(element.getAttribute('data-map-y0'));
  const x1 = Number(element.getAttribute('data-map-x1'));
  const y1 = Number(element.getAttribute('data-map-y1'));
  if (![x0, y0, x1, y1].every(Number.isFinite)) return null;
  return { x0, y0, x1, y1 };
}

function center(box: MapLabelBox) {
  return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
}

function isNear(first: MapLabelBox, second: MapLabelBox, xDistance: number, yDistance: number) {
  const a = center(first);
  const b = center(second);
  return Math.abs(a.x - b.x) <= xDistance && Math.abs(a.y - b.y) <= yDistance;
}

function parseMatrixTranslation(element: Element) {
  const transform = element.getAttribute('transform') ?? '';
  const match = transform.match(/matrix\(\s*([-+\d.e]+)[,\s]+[-+\d.e]+[,\s]+[-+\d.e]+[,\s]+[-+\d.e]+[,\s]+([-+\d.e]+)[,\s]+([-+\d.e]+)\s*\)/i);
  if (!match) return null;
  const x = Number(match[2]);
  const y = Number(match[3]);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

function isWithinLabel(point: { x: number; y: number }, box: MapLabelBox) {
  return point.x >= box.x0 - 1 && point.x <= box.x1 + 1
    && point.y >= box.y0 - 3 && point.y <= box.y1 + 3;
}

function isAirportLinkSegment(element: Element) {
  const point = parseMatrixTranslation(element);
  return point !== null && AIRPORT_LINK_SEGMENTS.some((segment) =>
    Math.abs(point.x - segment.x) < 0.1 && Math.abs(point.y - segment.y) < 0.1,
  );
}

function isAirportLinkStationMarker(element: Element) {
  const point = parseMatrixTranslation(element);
  return point !== null
    && point.x >= 420
    && point.x <= 812
    && Math.abs(point.y - 456.3568) < 1;
}

function isPurpleSouthBranchSegment(element: Element) {
  const point = parseMatrixTranslation(element);
  return point !== null
    && Math.abs(point.x - PURPLE_SOUTH_BRANCH_START.x) < 0.1
    && Math.abs(point.y - PURPLE_SOUTH_BRANCH_START.y) < 0.1;
}

function isPurpleSouthBranchMarker(element: Element) {
  const point = parseMatrixTranslation(element);
  return point !== null
    && point.x >= PURPLE_SOUTH_BRANCH_MARKERS.minX
    && point.x <= PURPLE_SOUTH_BRANCH_MARKERS.maxX
    && point.y > PURPLE_SOUTH_BRANCH_MARKERS.minY
    && point.y <= PURPLE_SOUTH_BRANCH_MARKERS.maxY;
}

function removeExcludedMapPaths(mapDocument: Document) {
  mapDocument.querySelectorAll('path[stroke], path[fill]').forEach((element) => {
    const stroke = (element.getAttribute('stroke') ?? '').toLowerCase();
    const fill = (element.getAttribute('fill') ?? '').toLowerCase();
    const strokeWidth = Number.parseFloat(element.getAttribute('stroke-width') ?? '0');

    if (REMOVED_LINE_COLORS.has(stroke) || REMOVED_LINE_COLORS.has(fill)) {
      element.remove();
      return;
    }

    if (stroke === PURPLE_LINE_COLOR && isPurpleSouthBranchSegment(element)) {
      element.setAttribute('d', 'M0 0V-23.535');
      return;
    }

    if (fill === PURPLE_LINE_COLOR && isPurpleSouthBranchMarker(element)) {
      element.remove();
      return;
    }

    if (stroke === RIVER_COLOR && strokeWidth > 0.5) {
      element.remove();
      return;
    }

    if (stroke === RAIL_TRACK_COLOR && !isAirportLinkSegment(element)) {
      element.remove();
      return;
    }

    if (fill === RAIL_TRACK_COLOR && !isAirportLinkStationMarker(element)) {
      element.remove();
    }
  });
}

function filterLabelsAndCollectBoxes(copyDocument: Document) {
  const labels = Array.from(copyDocument.querySelectorAll('[data-map-copy]'));
  const removable = new Set<Element>();

  for (const element of labels) {
    const rawText = normalizeText(element.getAttribute('data-map-copy') ?? '');
    const english = normalizeEnglish(englishSuffix(rawText));
    if (ENGLISH_LABELS_TO_REMOVE.has(english) || THAI_LABELS_TO_REMOVE.has(rawText)) {
      removable.add(element);
    }
  }

  const findLabelBoxes = (text: string) => labels
    .filter((element) => normalizeText(element.getAttribute('data-map-copy') ?? '') === text)
    .map(labelBox)
    .filter((box): box is MapLabelBox => box !== null);

  // "Bang Sue Junction" is split into separate English and Thai text elements.
  const junctionThaiBoxes = findLabelBoxes('ชุมทางบางซื่อ');
  for (const element of labels) {
    const text = normalizeText(element.getAttribute('data-map-copy') ?? '');
    if (text !== 'Bang Sue' && text !== 'Junction') continue;
    const box = labelBox(element);
    if (box && junctionThaiBoxes.some((thaiBox) => isNear(box, thaiBox, 20, 12))) {
      removable.add(element);
    }
  }

  // The Southern Line legend uses separate Thai, English, and "SRT" labels.
  const southernBoxes = labels
    .filter((element) => normalizeEnglish(englishSuffix(normalizeText(element.getAttribute('data-map-copy') ?? ''))) === 'southern line')
    .map(labelBox)
    .filter((box): box is MapLabelBox => box !== null);
  for (const element of labels) {
    const text = normalizeText(element.getAttribute('data-map-copy') ?? '');
    if (text !== 'SRT' && text !== 'สายใต้' && text !== 'รถไฟ') continue;
    const box = labelBox(element);
    if (box && southernBoxes.some((southernBox) => isNear(box, southernBox, 20, 15))) {
      removable.add(element);
    }
  }

  // Yellow Line uses small "YL" and station-number labels separate from names.
  const yellowCodeLabels = labels.filter(
    (element) => normalizeText(element.getAttribute('data-map-copy') ?? '') === 'YL',
  );
  const yellowCodeBoxes = yellowCodeLabels
    .map(labelBox)
    .filter((box): box is MapLabelBox => box !== null);
  yellowCodeLabels.forEach((element) => removable.add(element));
  for (const element of labels) {
    if (!/^\d{2}$/.test(normalizeText(element.getAttribute('data-map-copy') ?? ''))) continue;
    const box = labelBox(element);
    if (box && yellowCodeBoxes.some((yellowBox) => isNear(box, yellowBox, 1, 5))) {
      removable.add(element);
    }
  }

  // The Purple Line extension is labeled with PP17–PP33 codes near this branch.
  const purpleBranchCodes = labels.filter((element) => {
    if (normalizeText(element.getAttribute('data-map-copy') ?? '') !== 'PP') return false;
    const box = labelBox(element);
    return box !== null
      && center(box).x >= PURPLE_BRANCH_LABEL_BOX.x0
      && center(box).x <= PURPLE_BRANCH_LABEL_BOX.x1
      && center(box).y >= PURPLE_BRANCH_LABEL_BOX.y0
      && center(box).y <= PURPLE_BRANCH_LABEL_BOX.y1;
  });
  const purpleBranchCodeBoxes = purpleBranchCodes
    .map(labelBox)
    .filter((box): box is MapLabelBox => box !== null);
  purpleBranchCodes.forEach((element) => removable.add(element));
  for (const element of labels) {
    if (!/^\d{2}$/.test(normalizeText(element.getAttribute('data-map-copy') ?? ''))) continue;
    const box = labelBox(element);
    if (box && purpleBranchCodeBoxes.some((purpleBox) => isNear(box, purpleBox, 1, 5))) {
      removable.add(element);
    }
  }

  // This label marks the SRT railway branch beside Thon Buri.
  for (const element of labels) {
    if (normalizeText(element.getAttribute('data-map-copy') ?? '') === 'Railway รถไฟ') {
      removable.add(element);
    }
  }

  const boxes = Array.from(removable)
    .map(labelBox)
    .filter((box): box is MapLabelBox => box !== null);

  removable.forEach((element) => element.remove());
  return boxes;
}

function removeOutlinedLabels(mapDocument: Document, boxes: MapLabelBox[]) {
  mapDocument.querySelectorAll('use').forEach((element) => {
    const point = parseMatrixTranslation(element);
    if (point && boxes.some((box) => isWithinLabel(point, box))) {
      element.remove();
    }
  });
}

export function cleanTransitMapMarkup(mapSvg: string, copyTextSvg: string) {
  const parser = new DOMParser();
  const mapDocument = parser.parseFromString(mapSvg, 'image/svg+xml');
  const copyDocument = parser.parseFromString(copyTextSvg, 'image/svg+xml');
  if (mapDocument.querySelector('parsererror') || copyDocument.querySelector('parsererror')) {
    throw new Error('Could not read the transit map SVG data.');
  }

  const labelBoxes = filterLabelsAndCollectBoxes(copyDocument);
  removeOutlinedLabels(mapDocument, labelBoxes);
  removeExcludedMapPaths(mapDocument);

  return {
    mapSvg: new XMLSerializer().serializeToString(mapDocument.documentElement),
    copyTextSvg: new XMLSerializer().serializeToString(copyDocument.documentElement),
  };
}
