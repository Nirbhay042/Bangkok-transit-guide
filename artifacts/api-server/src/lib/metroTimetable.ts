export type MetroStation = {
  id: string;
  name: string;
  code: string | null;
  order: number;
};

export type MetroLine = {
  id: string;
  name: string;
  operator: string;
  color: string;
  sourceName: string;
  sourceUrl: string;
  stations: MetroStation[];
};

export type MetroTrainTime = {
  time: string | null;
  direction: string;
  platform: number | null;
};

export type MetroServicePeriod = {
  hours: string;
  intervals: string[];
};

export type MetroScheduledDeparture = {
  time: string;
  direction: string;
  trainNumber: string | null;
};

export type MetroTimetable = {
  lineId: string;
  lineName: string;
  operator: string;
  requestedDate: string;
  scheduleDate: string | null;
  dateAvailable: boolean;
  departureStation: MetroStation;
  arrivalStation: MetroStation;
  firstTrains: MetroTrainTime[];
  lastTrains: MetroTrainTime[];
  supplementaryTrains: MetroTrainTime[];
  scheduledDepartures: MetroScheduledDeparture[];
  serviceDay: "weekday" | "weekend-holiday";
  servicePeriods: MetroServicePeriod[];
  arrivalTime: null;
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
};

type BtsStationRecord = {
  StationId?: number;
  StationNameEN?: string;
  StationKey?: string;
  Orderlist?: number;
};

type BtsLineRecord = {
  LineId?: number;
  LineName_EN?: string;
  LineColor?: string;
  StationList?: BtsStationRecord[];
};

type BtsCatalogCache = {
  lines: MetroLine[];
  expiresAt: number;
};

type BemStationSchedule = {
  station: MetroStation;
  firstTrains: MetroTrainTime[];
  lastTrains: MetroTrainTime[];
};

type BemLineSchedule = {
  line: MetroLine;
  scheduleDate: string | null;
  stations: BemStationSchedule[];
};

type BemCache = {
  lines: BemLineSchedule[];
  expiresAt: number;
};

const BTS_API = "https://www.ebm.co.th/mobapi-routemap";
const BTS_DEFAULT_SOURCE = "https://www.bts.co.th/eng/traintime-frequency/";
const BEM_SOURCE = "https://metro.bemplc.co.th/Fare-Calculation?lang=en";
const SRT_RED_LINE_SOURCE = "https://www.srtet.co.th/en/fare-timetable";
const BTS_CATALOG_TTL_MS = 15 * 60 * 1000;
const BTS_SCHEDULE_TTL_MS = 5 * 60 * 1000;
const BEM_TTL_MS = 15 * 60 * 1000;
const SRT_RED_LINE_TTL_MS = 5 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 9000;
const SRT_RED_LINE_TIMEOUT_MS = 4500;

let btsCatalogCache: BtsCatalogCache | null = null;
let btsCatalogPending: Promise<MetroLine[]> | null = null;
let bemCache: BemCache | null = null;
let bemPending: Promise<BemLineSchedule[]> | null = null;
const btsScheduleCache = new Map<string, { value: unknown; expiresAt: number }>();
let srtRedLineCache: { line: MetroLine; scheduleDate: string | null; expiresAt: number } | null = null;
let srtRedLinePending: Promise<{ line: MetroLine; scheduleDate: string | null }> | null = null;
const srtRedLineStationCache = new Map<string, { html: string; expiresAt: number }>();

const btsLineDetails: Record<number, { operator: string; sourceName: string; sourceUrl: string }> = {
  1: {
    operator: "Bangkok Mass Transit System (BTS)",
    sourceName: "BTS Skytrain",
    sourceUrl: BTS_DEFAULT_SOURCE,
  },
  2: {
    operator: "Bangkok Mass Transit System (BTS)",
    sourceName: "BTS Skytrain",
    sourceUrl: BTS_DEFAULT_SOURCE,
  },
  3: {
    operator: "Bangkok Mass Transit System (BTS)",
    sourceName: "BTS Gold Line",
    sourceUrl: BTS_DEFAULT_SOURCE,
  },
  4: {
    operator: "Eastern Bangkok Monorail Company (EBM)",
    sourceName: "MRT Yellow Line",
    sourceUrl: "https://ebm.co.th/en/traintime-frequency",
  },
  5: {
    operator: "Northern Bangkok Monorail Company (NBM)",
    sourceName: "MRT Pink Line",
    sourceUrl: "https://nbm.co.th/en/traintime-frequency",
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function asNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function readJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) throw new Error(`Official timetable source returned ${response.status}.`);
  return response.json() as Promise<unknown>;
}

async function readText(url: string, timeoutMs = UPSTREAM_TIMEOUT_MS): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: "text/html" },
  });
  if (!response.ok) throw new Error(`Official timetable source returned ${response.status}.`);
  return response.text();
}

async function fetchBtsCatalog(): Promise<MetroLine[]> {
  const json = await readJson(`${BTS_API}/api/RouteMap/StationList?lang=en`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  const root = isRecord(json) ? json : {};
  if (root.IsSuccess !== true) throw new Error("BTS station directory was not available.");

  return asArray(root.data).flatMap((item): MetroLine[] => {
    if (!isRecord(item)) return [];
    const lineId = asNumber(item.LineId, -1);
    const details = btsLineDetails[lineId];
    const name = asString(item.LineName_EN).trim();
    if (!name || !details) return [];

    const stations = asArray(item.StationList).flatMap((stationValue, index): MetroStation[] => {
      if (!isRecord(stationValue)) return [];
      const id = asString(stationValue.StationId);
      const stationName = asString(stationValue.StationNameEN).trim();
      if (!id || !stationName) return [];
      return [{
        id,
        name: stationName,
        code: asString(stationValue.StationKey).trim() || null,
        order: asNumber(stationValue.Orderlist, index),
      }];
    });

    if (stations.length === 0) return [];
    return [{
      id: `bts-${lineId}`,
      name,
      operator: details.operator,
      color: asString(item.LineColor) || "#176C5A",
      sourceName: details.sourceName,
      sourceUrl: details.sourceUrl,
      stations,
    }];
  });
}

function isoDateFromDmy(value: string): string | null {
  const match = value.match(/(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function parseBemTable(html: string, lineName: "Blue Line" | "Purple Line"): BemLineSchedule | null {
  const table = [...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)]
    .map((match) => match[0])
    .find((candidate) => candidate.includes(`First -Last Train of ${lineName}.`));
  if (!table) return null;

  const idPrefix = lineName === "Blue Line" ? "BL" : "PP";
  const color = lineName === "Blue Line" ? "#0E4285" : "#784A96";
  const directions = lineName === "Blue Line"
    ? ["Tha Phra - Tao Poon - Lak Song Terminal", "Lak Song - Hua Lamphong - Tha Phra Terminal"]
    : ["To Khlong Bang Phai", "To Tao Poon"];
  const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((match) => match[1] ?? "");
  const stations: BemStationSchedule[] = [];

  for (const [index, row] of rows.entries()) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
      .map((match) => decodeHtml(match[1] ?? ""));
    if (cells.length < 6 || !new RegExp(`^${idPrefix}\\d{2}$`).test(cells[0] ?? "")) continue;

    const code = cells[0] ?? "";
    const name = cells[1] ?? "";
    if (!name) continue;
    const station: MetroStation = {
      id: `${code}-${index}`,
      name,
      code,
      order: stations.length,
    };
    const trainTime = (value: string, direction: string): MetroTrainTime => ({
      time: /^\d{2}:\d{2}$/.test(value) ? value : null,
      direction,
      platform: null,
    });
    stations.push({
      station,
      firstTrains: [trainTime(cells[2] ?? "", directions[0]!), trainTime(cells[4] ?? "", directions[1]!)],
      lastTrains: [trainTime(cells[3] ?? "", directions[0]!), trainTime(cells[5] ?? "", directions[1]!)],
    });
  }

  if (stations.length === 0) return null;
  const sourceDateLabel = html.match(/First\s*-\s*Last Train on\s*([\d-]+)/i)?.[1] ?? "";
  const sourceDate = isoDateFromDmy(sourceDateLabel);
  const line: MetroLine = {
    id: lineName === "Blue Line" ? "bem-blue" : "bem-purple",
    name: `MRT ${lineName}`,
    operator: "Bangkok Expressway and Metro Public Company Limited (BEM)",
    color,
    sourceName: `BEM ${lineName}`,
    sourceUrl: BEM_SOURCE,
    stations: stations.map(({ station }) => station),
  };
  return { line, scheduleDate: sourceDate, stations };
}

function parseSrtRedLineDate(html: string): string | null {
  const heading = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map((match) => decodeHtml(match[1] ?? ""))
    .find((value) => value.includes("Red Line Timetable"));
  const dateLabel = heading?.match(/\b\d{1,2}\s+[A-Za-z]+\s+\d{4}\b/)?.[0];
  if (!dateLabel) return null;
  const parsed = new Date(dateLabel);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : null;
}

function parseSrtRedLineLine(html: string): MetroLine | null {
  const stationSelect = html.match(/<select\b[^>]*name=["']s["'][^>]*>([\s\S]*?)<\/select>/i)?.[1] ?? "";
  const stations = [...stationSelect.matchAll(/<option\b[^>]*value=["'](\d+)["'][^>]*>([\s\S]*?)<\/option>/gi)]
    .map((match, order): MetroStation | null => {
      const id = match[1]?.trim() ?? "";
      const name = decodeHtml(match[2] ?? "");
      return id && name ? { id, name, code: null, order } : null;
    })
    .filter((station): station is MetroStation => station !== null);
  if (stations.length < 10) return null;
  return {
    id: "train-srt-red-line",
    name: "SRT Red Line",
    operator: "S.R.T. Electrified Train Company Limited (SRTET)",
    color: "#C92732",
    sourceName: "SRTET Red Line timetable",
    sourceUrl: SRT_RED_LINE_SOURCE,
    stations,
  };
}

async function fetchSrtRedLineCatalog(): Promise<{ line: MetroLine; scheduleDate: string | null }> {
  const html = await readText(SRT_RED_LINE_SOURCE, SRT_RED_LINE_TIMEOUT_MS);
  const line = parseSrtRedLineLine(html);
  if (!line) throw new Error("The official Red Line station list was not available.");
  return { line, scheduleDate: parseSrtRedLineDate(html) };
}

async function getSrtRedLineCatalog(): Promise<{ line: MetroLine; scheduleDate: string | null }> {
  if (srtRedLineCache && srtRedLineCache.expiresAt > Date.now()) {
    return { line: srtRedLineCache.line, scheduleDate: srtRedLineCache.scheduleDate };
  }
  if (srtRedLinePending) return srtRedLinePending;
  srtRedLinePending = fetchSrtRedLineCatalog();
  try {
    const catalog = await srtRedLinePending;
    srtRedLineCache = { ...catalog, expiresAt: Date.now() + SRT_RED_LINE_TTL_MS };
    return catalog;
  } finally {
    srtRedLinePending = null;
  }
}

async function fetchBemTimetables(): Promise<BemLineSchedule[]> {
  const html = await readText(BEM_SOURCE);
  return (["Blue Line", "Purple Line"] as const)
    .map((lineName) => parseBemTable(html, lineName))
    .filter((value): value is BemLineSchedule => value !== null);
}

async function getBtsCatalog(): Promise<MetroLine[]> {
  if (btsCatalogCache && btsCatalogCache.expiresAt > Date.now()) return btsCatalogCache.lines;
  if (btsCatalogPending) return btsCatalogPending;
  btsCatalogPending = fetchBtsCatalog();
  try {
    const lines = await btsCatalogPending;
    btsCatalogCache = { lines, expiresAt: Date.now() + BTS_CATALOG_TTL_MS };
    return lines;
  } finally {
    btsCatalogPending = null;
  }
}

async function getBemTimetables(): Promise<BemLineSchedule[]> {
  if (bemCache && bemCache.expiresAt > Date.now()) return bemCache.lines;
  if (bemPending) return bemPending;
  bemPending = fetchBemTimetables();
  try {
    const lines = await bemPending;
    bemCache = { lines, expiresAt: Date.now() + BEM_TTL_MS };
    return lines;
  } finally {
    bemPending = null;
  }
}

export async function getMetroLines(): Promise<{ lines: MetroLine[]; fetchedAt: string; warnings: string[] }> {
  const [btsResult, bemResult, redLineResult] = await Promise.allSettled([
    getBtsCatalog(),
    getBemTimetables(),
    getSrtRedLineCatalog(),
  ]);
  const lines = [
    ...(btsResult.status === "fulfilled" ? btsResult.value : []),
    ...(bemResult.status === "fulfilled" ? bemResult.value.map(({ line }) => line) : []),
    ...(redLineResult.status === "fulfilled" ? [redLineResult.value.line] : []),
  ];
  const warnings: string[] = [];
  if (btsResult.status === "rejected") warnings.push("BTS, Gold, Yellow and Pink line data could not be refreshed.");
  if (bemResult.status === "rejected") warnings.push("MRT Blue and Purple line data could not be refreshed.");
  if (redLineResult.status === "rejected") warnings.push("SRT Red Line station data could not be refreshed.");
  if (lines.length === 0) throw new Error("No official Bangkok rail timetable source is available.");
  return { lines, fetchedAt: new Date().toISOString(), warnings };
}

function redLineEndpointForRoute(fromStationId: string, toStationId: string): string | null {
  const paths = [
    ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
    ["3", "2", "1", "0"],
  ];
  for (const path of paths) {
    const fromIndex = path.indexOf(fromStationId);
    const toIndex = path.indexOf(toStationId);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) continue;
    return toIndex > fromIndex ? path.at(-1)! : path[0]!;
  }
  return null;
}

function parseSrtRedLineDepartures(
  html: string,
  departureStation: MetroStation,
  endpoint: MetroStation,
): MetroScheduledDeparture[] {
  const normalize = (value: string) => decodeHtml(value).replace(/\s+/g, " ").trim().toLocaleLowerCase();
  const expectedHeading = normalize(`Departure (${departureStation.name} - ${endpoint.name})`);
  const panels = [...html.matchAll(/<div\b[^>]*id=["']pane-[A-Z]["'][^>]*>/gi)];
  let table = "";
  for (const [index, panel] of panels.entries()) {
    const start = panel.index ?? 0;
    const nextStart = panels[index + 1]?.index ?? html.length;
    const segment = html.slice(start, nextStart);
    if (!normalize(segment).includes(expectedHeading)) continue;
    const tableMarker = segment.indexOf("table--time");
    const tableStart = segment.indexOf("<table", tableMarker);
    const tableEnd = tableStart >= 0 ? segment.indexOf("</table>", tableStart) : -1;
    if (tableStart >= 0 && tableEnd >= 0) {
      table = segment.slice(tableStart, tableEnd + "</table>".length);
      break;
    }
  }
  if (!table) return [];

  const cells = [...table.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
    .map((match) => decodeHtml(match[1] ?? ""));
  const times = new Set<string>();
  for (let index = 0; index < cells.length;) {
    const hourText = cells[index] ?? "";
    if (!/^\d{1,2}$/.test(hourText)) {
      index += 1;
      continue;
    }
    const hour = Number(hourText);
    if (hour < 0 || hour > 23) {
      index += 1;
      continue;
    }
    const minutes = cells.slice(index + 1, index + 13);
    for (const minuteText of minutes) {
      if (!/^\d{1,2}$/.test(minuteText)) continue;
      const minute = Number(minuteText);
      if (minute < 0 || minute > 59) continue;
      times.add(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
    }
    index += 13;
  }
  return [...times].map((time) => ({ time, direction: endpoint.name, trainNumber: null }));
}

async function fetchSrtRedLineStationPage(stationId: string): Promise<string> {
  const cached = srtRedLineStationCache.get(stationId);
  if (cached && cached.expiresAt > Date.now()) return cached.html;
  const html = await readText(`${SRT_RED_LINE_SOURCE}?s=${encodeURIComponent(stationId)}`, SRT_RED_LINE_TIMEOUT_MS);
  if (!html.includes("Red Line Timetable")) throw new Error("The official Red Line timetable page did not load.");
  srtRedLineStationCache.set(stationId, { html, expiresAt: Date.now() + SRT_RED_LINE_TTL_MS });
  return html;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function getServiceDay(date: string, publicHoliday: boolean): "weekday" | "weekend-holiday" {
  const day = new Date(`${date}T12:00:00.000Z`).getUTCDay();
  return publicHoliday || day === 0 || day === 6 ? "weekend-holiday" : "weekday";
}

function toTrainTimes(value: unknown): MetroTrainTime[] {
  return asArray(value).flatMap((entry): MetroTrainTime[] => {
    if (!isRecord(entry)) return [];
    const rawTime = asString(entry.Time).trim();
    return [{
      time: /^\d{2}:\d{2}$/.test(rawTime) ? rawTime : null,
      direction: asString(entry.fromstation_en).trim() || "Direction not provided",
      platform: Number.isFinite(Number(entry.platform)) ? Number(entry.platform) : null,
    }];
  });
}

function toServicePeriods(value: unknown): MetroServicePeriod[] {
  return asArray(value).flatMap((entry): MetroServicePeriod[] => {
    if (!isRecord(entry)) return [];
    const hours = asString(entry.ServiceHours).trim();
    if (!hours) return [];
    const intervals = asArray(entry.Time).map((item) => asString(item).trim()).filter(Boolean);
    return [{ hours, intervals }];
  });
}

function readEnvelopeData(value: unknown): unknown {
  return isRecord(value) && value.IsSuccess === true ? value.data : null;
}

async function fetchBtsStationData(stationId: string): Promise<{ schedule: unknown; frequency: unknown }> {
  const cacheKey = `station:${stationId}`;
  const cached = btsScheduleCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    const cachedValue = isRecord(cached.value) ? cached.value : {};
    return { schedule: cachedValue.schedule, frequency: cachedValue.frequency };
  }

  const body = JSON.stringify({ StationID: Number(stationId) });
  const [scheduleResponse, frequencyResponse] = await Promise.all([
    readJson(`${BTS_API}/api/RouteMap/FirstTrainLastTrain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
    readJson(`${BTS_API}/api/Service/FrequencyStation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  ]);
  const schedule = readEnvelopeData(scheduleResponse);
  const frequency = readEnvelopeData(frequencyResponse);
  if (!isRecord(schedule) || !Array.isArray(frequency)) {
    throw new Error("The operator did not return a station timetable.");
  }

  const value = { schedule, frequency };
  btsScheduleCache.set(cacheKey, { value, expiresAt: Date.now() + BTS_SCHEDULE_TTL_MS });
  return value;
}

export async function getMetroTimetable(input: {
  lineId: string;
  departureStationId: string;
  arrivalStationId: string;
  date: string;
  publicHoliday: boolean;
}): Promise<MetroTimetable> {
  if (!isIsoDate(input.date)) throw new Error("Choose a valid service date.");
  const serviceDay = getServiceDay(input.date, input.publicHoliday);
  const fetchedAt = new Date().toISOString();
  const allLines = await getMetroLines();
  const line = allLines.lines.find((candidate) => candidate.id === input.lineId);
  if (!line) throw new Error("Choose a line from the official operator directory.");
  const departureStation = line.stations.find((station) => station.id === input.departureStationId);
  const arrivalStation = line.stations.find((station) => station.id === input.arrivalStationId);
  if (!departureStation || !arrivalStation || departureStation.id === arrivalStation.id) {
    throw new Error("Choose two different stations on the selected line.");
  }

  if (line.id === "train-srt-red-line") {
    const catalog = await getSrtRedLineCatalog();
    const endpointId = redLineEndpointForRoute(departureStation.id, arrivalStation.id);
    const endpoint = line.stations.find((station) => station.id === endpointId);
    let dateAvailable = catalog.scheduleDate === input.date;
    let scheduledDepartures: MetroScheduledDeparture[] = [];
    if (dateAvailable && endpoint) {
      const html = await fetchSrtRedLineStationPage(departureStation.id);
      dateAvailable = parseSrtRedLineDate(html) === input.date;
      if (dateAvailable) scheduledDepartures = parseSrtRedLineDepartures(html, departureStation, endpoint);
    }
    return {
      lineId: line.id,
      lineName: line.name,
      operator: line.operator,
      requestedDate: input.date,
      scheduleDate: catalog.scheduleDate,
      dateAvailable,
      departureStation,
      arrivalStation,
      firstTrains: [],
      lastTrains: [],
      supplementaryTrains: [],
      scheduledDepartures,
      serviceDay,
      servicePeriods: [],
      arrivalTime: null,
      sourceName: line.sourceName,
      sourceUrl: line.sourceUrl,
      fetchedAt,
    };
  }

  if (line.id.startsWith("bts-")) {
    const { schedule, frequency } = await fetchBtsStationData(departureStation.id);
    const root = isRecord(schedule) ? schedule : {};
    const stationInfo = isRecord(root.StationInfo) ? root.StationInfo : {};
    const frequencyLine = asArray(frequency).find((item) =>
      isRecord(item) && asNumber(item.LineId, -1) === asNumber(root.LineId, -2),
    );
    const frequencyRecord = isRecord(frequencyLine) ? frequencyLine : {};
    const periods = serviceDay === "weekend-holiday" ? frequencyRecord.Holiday : frequencyRecord.Day;

    return {
      lineId: line.id,
      lineName: line.name,
      operator: line.operator,
      requestedDate: input.date,
      scheduleDate: null,
      dateAvailable: true,
      departureStation,
      arrivalStation,
      firstTrains: toTrainTimes(stationInfo.FirstTrain),
      lastTrains: toTrainTimes(stationInfo.LastTrain),
      supplementaryTrains: toTrainTimes(stationInfo.SupplyTrain),
      scheduledDepartures: [],
      serviceDay,
      servicePeriods: toServicePeriods(periods),
      arrivalTime: null,
      sourceName: line.sourceName,
      sourceUrl: line.sourceUrl,
      fetchedAt,
    };
  }

  const bemLines = await getBemTimetables();
  const bemLine = bemLines.find((candidate) => candidate.line.id === line.id);
  if (!bemLine) throw new Error("The selected MRT line timetable is not available.");
  const departure = bemLine.stations.find(({ station }) => station.id === departureStation.id);
  const dateAvailable = bemLine.scheduleDate === input.date;
  return {
    lineId: line.id,
    lineName: line.name,
    operator: line.operator,
    requestedDate: input.date,
    scheduleDate: bemLine.scheduleDate,
    dateAvailable,
    departureStation,
    arrivalStation,
    firstTrains: dateAvailable ? departure?.firstTrains ?? [] : [],
    lastTrains: dateAvailable ? departure?.lastTrains ?? [] : [],
    supplementaryTrains: [],
    scheduledDepartures: [],
    serviceDay,
    servicePeriods: [],
    arrivalTime: null,
    sourceName: line.sourceName,
    sourceUrl: line.sourceUrl,
    fetchedAt,
  };
}
