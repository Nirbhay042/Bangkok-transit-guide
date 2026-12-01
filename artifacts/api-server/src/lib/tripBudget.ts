import { z } from "zod/v4";
import type {
  MapRouteRequest,
  MapTransitLeg,
  PlannedDay,
  TripDayBudget,
  TripHotelOption,
  TripPlannerLocation,
  TripPlanRequest,
} from "@workspace/api-zod";
import type { MetroLine } from "./metroTimetable";
import type { CatalogPlace } from "./guideCatalog";

const hotelResearchResultSchema = z.object({
  options: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    area: z.string().trim().max(160),
    sourceTitle: z.string().trim().min(1).max(300),
  })).max(5),
});

const HOTEL_RESEARCH_JSON_SCHEMA = {
  type: "object",
  properties: {
    options: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          area: { type: "string" },
          sourceTitle: { type: "string" },
        },
        required: ["name", "area", "sourceTitle"],
        additionalProperties: false,
      },
    },
  },
  required: ["options"],
  additionalProperties: false,
} as const;

type ResearchCandidate = z.infer<typeof hotelResearchResultSchema>["options"][number];
type GroundingChunk = { web?: { title?: string; uri?: string } };
type HotelResearchStatus = "available" | "no_results" | "unavailable";
type HotelSearchResponse = { text?: string | null; groundingChunks?: unknown[] };
type HotelSearchRunner = (prompt: string) => Promise<HotelSearchResponse>;

const lodgingCache = new Map<string, { expiresAt: number; options: TripHotelOption[]; status: HotelResearchStatus }>();
const MAX_LODGING_CACHE_ITEMS = 100;
const LODGING_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_TRANSIT_LEGS = 8;
export const GUIDE_HOTEL_SOURCE_TITLE = "Bangkok Transit Guide curated hotel";

function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function canonicalSourceUrl(value: string): string | null {
  if (value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    return `${url.origin}${url.pathname}`.replace(/\/+$/, "").toLowerCase();
  } catch {
    return null;
  }
}

function clampCache() {
  if (lodgingCache.size <= MAX_LODGING_CACHE_ITEMS) return;
  const oldestKey = lodgingCache.keys().next().value;
  if (oldestKey) lodgingCache.delete(oldestKey);
}

function makeHotelOption({
  name,
  area,
  sourceTitle,
  sourceUrl,
  sourceQuote,
  checkedAt,
}: {
  name: string;
  area: string;
  sourceTitle: string;
  sourceUrl: string;
  sourceQuote: string;
  checkedAt: string;
}): TripHotelOption {
  return {
    name,
    area,
    nightlyPriceThb: null,
    stayTotalThb: null,
    sourceCurrency: null,
    sourceAmount: null,
    fxRateToThb: null,
    fxRateDate: null,
    priceBasis: "unknown",
    priceMatchedDates: false,
    sourceTitle,
    sourceUrl,
    sourceQuote: sourceQuote.slice(0, 1200),
    checkedAt,
    availabilityStatus: "not_confirmed",
  };
}

function curatedHotelFallback(
  websiteHotels: CatalogPlace[],
  firstArea: string,
  checkedAt: string,
): TripHotelOption[] {
  const wanted = new Set(normalizeText(firstArea).split(" ").filter((word) => word.length > 2));
  return websiteHotels
    .map((hotel) => {
      const hotelWords = new Set(normalizeText(`${hotel.area} ${hotel.station}`).split(" "));
      const relevance = [...wanted].filter((word) => hotelWords.has(word)).length;
      return { hotel, relevance };
    })
    .sort((left, right) => right.relevance - left.relevance)
    .slice(0, 5)
    .map(({ hotel }) => {
      const searchUrl = new URL("https://www.google.com/search");
      searchUrl.searchParams.set("q", `${hotel.name} ${hotel.area} Bangkok hotel`);
      return makeHotelOption({
        name: hotel.name,
        area: hotel.area,
        sourceTitle: GUIDE_HOTEL_SOURCE_TITLE,
        sourceUrl: searchUrl.toString(),
        sourceQuote: `${hotel.detail} Nearest rail: ${hotel.station}. Curated guide suggestion; current dates, prices, and availability are not verified.`,
        checkedAt,
      });
    });
}

function groundedHotelOptions(
  research: unknown,
  chunks: unknown[],
  fallbackArea: string,
  checkedAt: string,
): TripHotelOption[] {
  const parsed = hotelResearchResultSchema.parse(research);
  const sources = chunks
    .map((chunk) => (chunk && typeof chunk === "object" ? chunk as GroundingChunk : {}))
    .map((chunk) => ({
      title: chunk.web?.title?.trim().slice(0, 300) ?? "",
      url: chunk.web?.uri?.trim() ?? "",
      canonicalUrl: chunk.web?.uri ? canonicalSourceUrl(chunk.web.uri) : null,
    }));
  const seen = new Set<string>();
  const options: TripHotelOption[] = [];

  for (const candidate of parsed.options) {
    const source = sources.find((entry) =>
      entry.title
      && normalizeText(entry.title) === normalizeText(candidate.sourceTitle)
      && entry.canonicalUrl,
    );
    if (!source?.canonicalUrl || !source.url || seen.has(source.canonicalUrl)) continue;
    seen.add(source.canonicalUrl);
    options.push(makeHotelOption({
      name: candidate.name,
      area: candidate.area || fallbackArea,
      sourceTitle: source.title,
      sourceUrl: source.url,
      sourceQuote: "Google Search grounded this hotel suggestion. Exact rates for the selected dates and guests, and room availability, are not independently verified. Check the source before booking.",
      checkedAt,
    }));
    if (options.length >= 5) break;
  }
  return options;
}

async function searchHotelsWithGemini(prompt: string): Promise<HotelSearchResponse> {
  const { DIRECT_GEMINI_MODEL, generateDirectGeminiContent } = await import("./directGemini.ts");
  const response = await generateDirectGeminiContent({
    model: DIRECT_GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction: "Use Google Search grounding. Return only properties supported by a cited web source. Do not invent current rates or availability.",
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseJsonSchema: HOTEL_RESEARCH_JSON_SCHEMA,
      maxOutputTokens: 8192,
    },
  });
  return {
    text: response.text,
    groundingChunks: response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [],
  };
}

export async function researchHotelOptions(
  request: TripPlanRequest,
  firstArea: string,
  websiteHotels: CatalogPlace[],
  searchHotels: HotelSearchRunner = searchHotelsWithGemini,
): Promise<{ options: TripHotelOption[]; status: HotelResearchStatus }> {
  const cacheKey = JSON.stringify([
    normalizeText(firstArea),
    request.checkIn,
    request.checkOut,
    request.guestCount,
    request.budgetThb,
    websiteHotels.map(({ id, name }) => `${id}:${name}`),
  ]);
  const cached = lodgingCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return { options: cached.options, status: cached.status };

  const checkedAt = new Date().toISOString();
  const fallback = () => curatedHotelFallback(websiteHotels, firstArea, checkedAt);
  const knownHotels = websiteHotels.map(({ id, name, area, station }) => ({ id, name, area, station }));
  const prompt = [
    "Find up to five Bangkok hotel, guesthouse, or hostel suggestions near the first itinerary area for the requested stay dates and guests.",
    "Use Google Search grounding and only include a property clearly supported by a grounded web source.",
    "For sourceTitle, copy the exact title of one cited web source. Do not make up a title, URL, property, neighborhood, price, or availability.",
    "Prefer affordable stays relevant to the daily budget target, but never claim that a property fits the budget without a verifiable exact rate.",
    "Do not return prices or availability. The application marks both unverified unless it can independently validate the booking source.",
    "If a source does not identify the hotel's area, use the requested search area rather than guessing.",
    JSON.stringify({
      area: firstArea,
      checkIn: request.checkIn,
      checkOut: request.checkOut,
      guests: request.guestCount,
      totalTripBudgetThb: request.budgetThb,
      tripDays: request.days,
      dailyBudgetTargetThb: Math.floor(request.budgetThb / request.days),
      websiteHotelDirectory: knownHotels,
    }),
  ].join("\n");

  try {
    const response = await searchHotels(prompt);
    const research = hotelResearchResultSchema.parse(JSON.parse(response.text ?? ""));
    const liveOptions = groundedHotelOptions(
      research,
      response.groundingChunks ?? [],
      firstArea,
      checkedAt,
    );
    const options = liveOptions.length ? liveOptions : fallback();
    const status = options.length ? "available" : "unavailable";
    lodgingCache.set(cacheKey, { expiresAt: Date.now() + LODGING_CACHE_TTL_MS, options, status });
    clampCache();
    return { options, status };
  } catch {
    const options = fallback();
    const status = options.length ? "available" : "unavailable";
    lodgingCache.set(cacheKey, { expiresAt: Date.now() + LODGING_CACHE_TTL_MS, options, status });
    clampCache();
    return { options, status };
  }
}

function fareProduct(line: MetroLine): "bts" | "mrt-blue-purple" | "pink" | "yellow" | "gold" | "arl" | "dark-red" | "light-red" | "brt" | null {
  const key = `${line.id} ${line.name} ${line.operator}`.toLocaleLowerCase();
  if (/bts.*sukhumvit|sukhumvit.*line/.test(key)) return "bts";
  if (/bts.*silom|silom.*line/.test(key)) return "bts";
  if (/mrt.*blue|blue.*line/.test(key)) return "mrt-blue-purple";
  if (/mrt.*purple|purple.*line/.test(key)) return "mrt-blue-purple";
  if (/pink.*line/.test(key)) return "pink";
  if (/yellow.*line/.test(key)) return "yellow";
  if (/gold.*line/.test(key)) return "gold";
  if (/airport.*rail|airport city/.test(key)) return "arl";
  if (/dark red/.test(key)) return "dark-red";
  if (/light red/.test(key)) return "light-red";
  if (/brt/.test(key)) return "brt";
  return null;
}

function normalizeStation(value: string): string {
  return normalizeText(value)
    .replace(/^(bts|mrt|srt|airport rail link|airport city line)\s+/, "")
    .replace(/\s+(station|station stop)$/, "")
    .trim();
}

function stationIndex(line: MetroLine, name: string): number | null {
  const target = normalizeStation(name);
  const exact = line.stations.find((station) => normalizeStation(station.name) === target);
  if (exact) return exact.order;
  const prefix = line.stations.filter((station) => {
    const normalized = normalizeStation(station.name);
    return normalized.startsWith(target) || target.startsWith(normalized);
  });
  return prefix.length === 1 ? prefix[0]!.order : null;
}

function lineForLeg(leg: MapTransitLeg, lines: MetroLine[]): MetroLine | null {
  const routeName = normalizeText(leg.routeName ?? "");
  const byName = lines.filter((line) => {
    const name = normalizeText(line.name);
    return name && (routeName.includes(name) || name.includes(routeName));
  });
  const validByName = byName.filter((line) =>
    stationIndex(line, leg.fromName) !== null && stationIndex(line, leg.toName) !== null,
  );
  if (validByName.length === 1) return validByName[0]!;
  if (routeName && !/^(transit|rail|metro|train|subway|train service)$/.test(routeName)) return null;
  const byStations = lines.filter((line) =>
    stationIndex(line, leg.fromName) !== null && stationIndex(line, leg.toName) !== null,
  );
  return byStations.length === 1 ? byStations[0]! : null;
}

function fareForProduct(
  product: ReturnType<typeof fareProduct>,
  hops: number,
  lines: Set<string>,
): number | null {
  if (product === "bts") {
    let fare = hops <= 1 ? 17
      : hops === 2 ? 25
        : hops === 3 ? 28
          : hops === 4 ? 32
            : hops === 5 ? 35
              : hops === 6 ? 40
                : hops === 7 ? 43
                  : hops <= 12 ? 47 : 62;
    if (lines.has("Sukhumvit Line") && lines.has("Silom Line") && fare === 62) fare = 68;
    return fare;
  }
  if (product === "mrt-blue-purple") {
    const crossLine = lines.has("MRT Blue Line") && lines.has("MRT Purple Line");
    return hops <= 1 ? 17 : Math.min(17 + Math.floor((hops - 1) * 2.45), crossLine ? 71 : 45);
  }
  if (product === "pink" || product === "yellow") return hops <= 1 ? 15 : Math.min(15 + (hops - 1) * 2, 45);
  if (product === "gold") return 16;
  if (product === "arl") return hops <= 1 ? 15 : Math.min(15 + (hops - 1) * 5, 45);
  if (product === "dark-red") return hops <= 1 ? 12 : Math.min(12 + (hops - 1) * 3, 42);
  if (product === "light-red") return hops <= 1 ? 12 : Math.min(12 + (hops - 1) * 4, 35);
  if (product === "brt") return hops <= 3 ? 15 : Math.min(15 + (hops - 3) * 2, 30);
  return null;
}

export function calculateFareFromTransitLegs(
  legs: MapTransitLeg[],
  metroLines: MetroLine[],
): number | null {
  let total = 0;
  let active: { product: NonNullable<ReturnType<typeof fareProduct>>; hops: number; lines: Set<string> } | null = null;
  const addActiveFare = () => {
    if (!active) return true;
    const fare = fareForProduct(active.product, active.hops, active.lines);
    if (fare === null) return false;
    total += fare;
    active = null;
    return true;
  };
  for (const leg of legs) {
    if (leg.mode.toLocaleUpperCase() === "WALK") continue;
    const line = lineForLeg(leg, metroLines);
    if (!line) return null;
    const product = fareProduct(line);
    if (!product) return null;
    const from = stationIndex(line, leg.fromName);
    const to = stationIndex(line, leg.toName);
    if (from === null || to === null) return null;
    const hops = Math.abs(to - from);
    if (hops === 0) return null;

    if (active && active.product !== product && !addActiveFare()) return null;
    active ??= { product, hops: 0, lines: new Set<string>() };
    active.hops += hops;
    const normalizedLineName = normalizeText(line.name);
    if (product === "bts") {
      if (normalizedLineName.includes("sukhumvit")) active.lines.add("Sukhumvit Line");
      if (normalizedLineName.includes("silom")) active.lines.add("Silom Line");
    } else if (product === "mrt-blue-purple") {
      if (normalizedLineName.includes("blue")) active.lines.add("MRT Blue Line");
      if (normalizedLineName.includes("purple")) active.lines.add("MRT Purple Line");
    }
  }
  return addActiveFare() ? total : null;
}

type CoordinateLocation = Pick<TripPlannerLocation, "id" | "latitude" | "longitude">;
type TransitRouteRunner = (request: MapRouteRequest) => Promise<{ alternatives: Array<{ legs?: MapTransitLeg[] }> }>;
type MetroLineLoader = () => Promise<{ lines: MetroLine[] }>;

const defaultTransitRouteRunner: TransitRouteRunner = async (request) => {
  const { calculateMotisTransitRoute } = await import("./mapProviders");
  return calculateMotisTransitRoute(request);
};

const defaultMetroLineLoader: MetroLineLoader = async () => {
  const { getMetroLines } = await import("./metroTimetable");
  return getMetroLines();
};

export async function calculatePlanTransitBudgets(
  request: TripPlanRequest,
  planDays: PlannedDay[],
  guidePlaces: CatalogPlace[],
  routeRunner: TransitRouteRunner = defaultTransitRouteRunner,
  loadMetroLines: MetroLineLoader = defaultMetroLineLoader,
): Promise<Array<{ fareThb: number | null; status: "available" | "partial" | "unavailable" }>> {
  const coordinates = new Map<string, CoordinateLocation>();
  coordinates.set(request.origin.id, request.origin);
  for (const destination of request.destinations) coordinates.set(destination.id, destination);
  for (const place of guidePlaces) {
    coordinates.set(place.id, { id: place.id, latitude: place.coordinates[0], longitude: place.coordinates[1] });
  }

  const pairsByDay: Array<Array<{ origin: CoordinateLocation; destination: CoordinateLocation; departureTime: string }>> = [];
  let previous: CoordinateLocation | null = null;
  let routeLimitReached = false;
  for (const [dayIndex, day] of planDays.entries()) {
    const dayPairs: Array<{ origin: CoordinateLocation; destination: CoordinateLocation; departureTime: string }> = [];
    for (const stop of day.stops) {
      const next = coordinates.get(stop.placeId);
      if (!next) {
        routeLimitReached = true;
        continue;
      }
      if (previous && previous.id !== next.id) {
        const date = new Date(`${request.checkIn}T00:00:00Z`);
        date.setUTCDate(date.getUTCDate() + dayIndex);
        const time = /^\d{2}:\d{2}$/.test(stop.time) ? stop.time : "09:00";
        dayPairs.push({
          origin: previous,
          destination: next,
          departureTime: `${date.toISOString().slice(0, 10)}T${time}:00+07:00`,
        });
      }
      previous = next;
    }
    pairsByDay.push(dayPairs);
  }

  const allPairs = pairsByDay.flat();
  if (!allPairs.length) {
    return planDays.map(() => ({ fareThb: null, status: "unavailable" }));
  }
  const routeablePairCount = Math.min(allPairs.length, MAX_TRANSIT_LEGS);
  const results = new Array<number | null>(allPairs.length).fill(null);
  try {
    const { lines } = await loadMetroLines();
    for (let start = 0; start < routeablePairCount; start += 3) {
      const chunk = allPairs.slice(start, Math.min(start + 3, routeablePairCount));
      const chunkResults = await Promise.all(chunk.map(async (pair) => {
        try {
          const route = await routeRunner({
            origin: { latitude: pair.origin.latitude, longitude: pair.origin.longitude },
            destination: { latitude: pair.destination.latitude, longitude: pair.destination.longitude },
            departureTime: pair.departureTime,
            arriveBy: false,
          });
          const legs = route.alternatives[0]?.legs;
          return legs ? calculateFareFromTransitLegs(legs, lines) : null;
        } catch {
          return null;
        }
      }));
      chunkResults.forEach((fare, index) => { results[start + index] = fare; });
    }
  } catch {
    return planDays.map(() => ({ fareThb: null, status: "unavailable" }));
  }

  let pairIndex = 0;
  return pairsByDay.map((dayPairs) => {
    const dayResults = dayPairs.map(() => results[pairIndex++] ?? null);
    const anyKnown = dayResults.some((fare) => fare !== null);
    const allKnown = dayResults.every((fare) => fare !== null) && pairIndex <= routeablePairCount;
    const fareThb = anyKnown ? dayResults.reduce<number>((sum, fare) => sum + (fare ?? 0), 0) : null;
    const status = !anyKnown
      ? "unavailable"
      : allKnown && !routeLimitReached
        ? "available"
        : "partial";
    return { fareThb, status };
  });
}

export function buildDayBudget(
  targetThb: number,
  hotelThb: number | null,
  transitFareThb: number | null,
  transitStatus: "available" | "partial" | "unavailable",
): TripDayBudget {
  const knownCostThb = (hotelThb ?? 0) + (transitFareThb ?? 0);
  const hasUnknownCost = hotelThb === null || transitFareThb === null || transitStatus !== "available";
  const status = knownCostThb > targetThb ? "over_target" : hasUnknownCost ? "incomplete" : "within_target";
  return {
    targetThb,
    hotelThb,
    transitFareThb,
    knownCostThb,
    remainingThb: hasUnknownCost ? null : targetThb - knownCostThb,
    status,
    transitStatus,
  };
}

export function allocateDailyBudget(totalBudgetThb: number, days: number): number[] {
  if (!Number.isInteger(totalBudgetThb) || totalBudgetThb < 0 || !Number.isInteger(days) || days < 1) {
    throw new Error("A non-negative whole-THB budget and at least one day are required.");
  }
  const base = Math.floor(totalBudgetThb / days);
  const remainder = totalBudgetThb % days;
  return Array.from({ length: days }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function makeRouteRequest(
  origin: CoordinateLocation,
  destination: CoordinateLocation,
  departureTime: string,
): MapRouteRequest {
  return {
    origin: { latitude: origin.latitude, longitude: origin.longitude },
    destination: { latitude: destination.latitude, longitude: destination.longitude },
    departureTime,
    arriveBy: false,
  };
}
