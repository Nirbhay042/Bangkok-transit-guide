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

const HOTEL_PRICE_FX = {
  checkedAt: "2026-11-10",
  ratesToThb: {
    THB: 1,
    USD: 33.3527,
    INR: 0.356294,
    CAD: 23.6287,
    AUD: 23.1009,
  },
} as const;

const hotelResearchResultSchema = z.object({
  options: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    area: z.string().trim().max(160),
    sourceUrl: z.string().url().max(2048),
    sourceAmount: z.number().nonnegative().nullable(),
    sourceCurrency: z.string().trim().max(8).nullable(),
    priceBasis: z.enum(["per_night", "total_stay", "unknown"]),
  })).max(5),
});

const HOTEL_RESEARCH_FORMAT = {
  type: "json_schema" as const,
  name: "bangkok_hotel_research",
  strict: true,
  schema: {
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
            sourceUrl: { type: "string" },
            sourceAmount: { type: ["number", "null"] },
            sourceCurrency: { type: ["string", "null"] },
            priceBasis: { type: "string", enum: ["per_night", "total_stay", "unknown"] },
          },
          required: ["name", "area", "sourceUrl", "sourceAmount", "sourceCurrency", "priceBasis"],
          additionalProperties: false,
        },
      },
    },
    required: ["options"],
    additionalProperties: false,
  },
};

type WebResult = { title?: string; url?: string; snippet?: string };
type ResearchCandidate = z.infer<typeof hotelResearchResultSchema>["options"][number];
type PriceToken = { amount: number; currency: string };
type HotelResearchStatus = "available" | "no_results" | "unavailable";

const lodgingCache = new Map<string, { expiresAt: number; options: TripHotelOption[]; status: HotelResearchStatus }>();
const MAX_LODGING_CACHE_ITEMS = 100;
const LODGING_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_TRANSIT_LEGS = 8;

function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function canonicalSourceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    return `${url.origin}${url.pathname}`.replace(/\/+$/, "").toLowerCase();
  } catch {
    return null;
  }
}

function formatDateParts(value: string): { iso: string; month: string; day: number; year: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  if (date.toISOString().slice(0, 10) !== value) return null;
  return {
    iso: value,
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(date),
    day: day!,
    year: year!,
  };
}

function evidenceMatchesStay(
  evidence: string,
  sourceUrl: string,
  checkIn: string,
  checkOut: string,
  guestCount: number,
): boolean {
  const text = `${evidence} ${sourceUrl}`;
  const normalized = normalizeText(text);
  const checkInDate = formatDateParts(checkIn);
  const checkOutDate = formatDateParts(checkOut);
  if (!checkInDate || !checkOutDate) return false;
  const hasBothIsoDates = text.includes(checkInDate.iso) && text.includes(checkOutDate.iso);
  const monthRange = new RegExp(
    `\\b${checkInDate.month}\\s+${checkInDate.day}\\s*(?:-|–|—|to)\\s*(?:${checkOutDate.month}\\s+)?${checkOutDate.day}(?:,?\\s*${checkOutDate.year})?\\b`,
    "i",
  );
  const hasDateRange = monthRange.test(text)
    || (
      normalized.includes(`${checkInDate.month} ${checkInDate.day} ${checkInDate.year}`.toLocaleLowerCase())
      && normalized.includes(`${checkOutDate.month} ${checkOutDate.day} ${checkOutDate.year}`.toLocaleLowerCase())
    );
  const hasGuestCount = new RegExp(`\\b${guestCount}\\s*(?:adult|adults|guest|guests|people)\\b`, "i").test(text)
    || new RegExp(`(?:adults|guests|occupancies)[=:/_-]+${guestCount}\\b`, "i").test(text);
  return (hasBothIsoDates || hasDateRange) && hasGuestCount;
}

function priceTokens(value: string): PriceToken[] {
  const tokens: PriceToken[] = [];
  const patterns: Array<{ currency: string; expression: RegExp }> = [
    { currency: "THB", expression: /(?:฿\s*|THB\s*)(\d[\d,]*(?:\.\d+)?)/gi },
    { currency: "USD", expression: /(?:US\$\s*|USD\s*|\$\s*)(\d[\d,]*(?:\.\d+)?)/gi },
    { currency: "INR", expression: /(?:₹\s*|INR\s*|Rs\.?\s*)(\d[\d,]*(?:\.\d+)?)/gi },
    { currency: "CAD", expression: /(?:CA\$\s*|CAD\s*)(\d[\d,]*(?:\.\d+)?)/gi },
    { currency: "AUD", expression: /(?:AU\$\s*|AUD\s*)(\d[\d,]*(?:\.\d+)?)/gi },
  ];
  for (const pattern of patterns) {
    for (const match of value.matchAll(pattern.expression)) {
      const amount = Number(match[1]!.replaceAll(",", ""));
      if (Number.isFinite(amount) && amount > 0) tokens.push({ amount, currency: pattern.currency });
    }
  }
  return tokens;
}

function rateBasisIsVisible(value: string, basis: ResearchCandidate["priceBasis"], nights: number): boolean {
  const normalized = value.toLocaleLowerCase();
  if (basis === "per_night") {
    return /per night|\/\s*night|nightly|a night/.test(normalized);
  }
  if (basis === "total_stay") {
    return new RegExp(`\\b${nights}\\s*nights?\\b`, "i").test(value)
      || /total for (?:the )?stay|stay total|entire stay/.test(normalized);
  }
  return false;
}

function isAmbiguousPrice(value: string): boolean {
  return /\d[\d,]*(?:\.\d+)?\s*(?:-|–|—|to)\s*(?:฿|THB|USD|US\$|₹|INR|CAD|CA\$|AUD|AU\$)?\s*\d/i.test(value)
    || /\bfrom\b.{0,24}(?:฿|THB|USD|US\$|₹|INR|CAD|CA\$|AUD|AU\$|\$)\s*\d/i.test(value);
}

function ratesToThb(currency: string): number | null {
  const key = currency.trim().toUpperCase() as keyof typeof HOTEL_PRICE_FX.ratesToThb;
  return HOTEL_PRICE_FX.ratesToThb[key] ?? null;
}

function clampCache() {
  if (lodgingCache.size <= MAX_LODGING_CACHE_ITEMS) return;
  const oldestKey = lodgingCache.keys().next().value;
  if (oldestKey) lodgingCache.delete(oldestKey);
}

export async function researchHotelOptions(
  request: TripPlanRequest,
  firstArea: string,
  websiteHotels: CatalogPlace[],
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

  const knownHotels = websiteHotels.map(({ id, name, area, station }) => ({ id, name, area, station }));
  const prompt = [
    "Find up to five Bangkok hotel options close to the first itinerary area for the exact stay below.",
    "Search broadly for budget-appropriate stays such as hotels, guesthouses, or hostels; the supplied site directory is a reference, not the only source.",
    "Rank options with exact verified rates at or below the daily budget target first; if none are verifiable, return useful source-backed alternatives without saying they fit the budget.",
    "Use only a source result whose title or snippet identifies the hotel. Copy the source URL exactly.",
    "Only return sourceAmount when the exact dates, guest count, currency amount, and whether the price is per night or total stay are visible in that source result.",
    "If the exact dates, guest count, or price basis is not visible, use null for sourceAmount and sourceCurrency and set priceBasis to unknown.",
    "Never invent a price, convert currencies, claim room availability, or claim that a booking is confirmed.",
    "The trip budget is total for all days; use it to rank options only when an exact stay total is visible.",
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
    const { openai } = await import("@workspace/integrations-openai-ai-server");
    const response = await openai.responses.create({
      model: "gpt-5.6-luna",
      input: prompt,
      tools: [{
        type: "web_search",
        search_context_size: "low",
        user_location: { type: "approximate", country: "TH", city: "Bangkok" },
      }],
      max_output_tokens: 1800,
      include: ["web_search_call.results", "web_search_call.action.sources"],
      text: { format: HOTEL_RESEARCH_FORMAT },
    });
    if (response.status !== "completed" || !response.output_text) {
      return { options: [], status: "unavailable" };
    }

    const research = hotelResearchResultSchema.parse(JSON.parse(response.output_text));
    const results = (response.output as unknown as Array<{ type: string; results?: WebResult[] }>).flatMap((item): WebResult[] =>
      item.type === "web_search_call"
        ? (item.results ?? [])
        : [],
    );
    const nights = Math.max(1, Math.round(
      (Date.parse(`${request.checkOut}T00:00:00Z`) - Date.parse(`${request.checkIn}T00:00:00Z`)) / 86_400_000,
    ));
    const checkedAt = new Date().toISOString();
    const options: TripHotelOption[] = [];

    for (const candidate of research.options) {
      const candidateCanonicalUrl = canonicalSourceUrl(candidate.sourceUrl);
      if (!candidateCanonicalUrl) continue;
      const source = results.find((result) => canonicalSourceUrl(result.url ?? "") === candidateCanonicalUrl);
      if (!source?.url || !source.snippet || !source.title) continue;
      const sourceText = `${source.title} ${source.snippet}`;
      if (!normalizeText(sourceText).includes(normalizeText(candidate.name))) continue;

      const priceMatchedDates = evidenceMatchesStay(
        source.snippet,
        source.url,
        request.checkIn,
        request.checkOut,
        request.guestCount,
      );
      const matchingToken = candidate.sourceAmount === null || !candidate.sourceCurrency
        || isAmbiguousPrice(source.snippet)
        ? null
        : priceTokens(source.snippet).find((token) =>
            token.currency === candidate.sourceCurrency!.toUpperCase()
            && Math.abs(token.amount - candidate.sourceAmount!) < 0.01,
          ) ?? null;
      const amountIsSupported = priceMatchedDates
        && matchingToken !== null
        && rateBasisIsVisible(source.snippet, candidate.priceBasis, nights);
      const currency = amountIsSupported ? matchingToken.currency : null;
      const sourceAmount = amountIsSupported ? matchingToken.amount : null;
      const fxRate = currency ? ratesToThb(currency) : null;
      let nightlyPriceThb: number | null = null;
      let stayTotalThb: number | null = null;
      if (amountIsSupported && sourceAmount !== null && fxRate !== null) {
        const amountInThb = Math.round(sourceAmount * fxRate);
        if (candidate.priceBasis === "per_night") {
          nightlyPriceThb = amountInThb;
          stayTotalThb = amountInThb * nights;
        } else if (candidate.priceBasis === "total_stay") {
          stayTotalThb = amountInThb;
          nightlyPriceThb = Math.round(amountInThb / nights);
        }
      }
      options.push({
        name: candidate.name,
        area: candidate.area || firstArea,
        nightlyPriceThb,
        stayTotalThb,
        sourceCurrency: currency,
        sourceAmount,
        fxRateToThb: currency && currency !== "THB" ? fxRate : null,
        fxRateDate: currency && currency !== "THB" ? HOTEL_PRICE_FX.checkedAt : null,
        priceBasis: amountIsSupported ? candidate.priceBasis : "unknown",
        priceMatchedDates: amountIsSupported,
        sourceTitle: source.title.slice(0, 300),
        sourceUrl: source.url,
        sourceQuote: source.snippet.slice(0, 1200),
        checkedAt,
        availabilityStatus: "not_confirmed",
      });
      if (options.length >= 5) break;
    }

    const status = options.length ? "available" : "no_results";
    lodgingCache.set(cacheKey, { expiresAt: Date.now() + LODGING_CACHE_TTL_MS, options, status });
    clampCache();
    return { options, status };
  } catch {
    return { options: [], status: "unavailable" };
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
