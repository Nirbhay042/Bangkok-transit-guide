import { and, desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GenerateTripPlanBody,
  GenerateTripPlanResponse,
  GetPersonalizedRecommendationsBody,
  GetPersonalizedRecommendationsResponse,
  SummarizePlaceReviewsBody,
  SummarizePlaceReviewsResponse,
} from "@workspace/api-zod";
import { GoogleGenAI } from "@google/genai";
import { db, reviewsTable } from "@workspace/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { requireAuth, requireUserId } from "../middlewares/auth";
import { catalogById, guideCatalog } from "../lib/guideCatalog";
import { takeRateLimit } from "../lib/authSecurity";
import { validateGeneratedTripPlan } from "../lib/tripPlanValidation";
import {
  allocateDailyBudget,
  buildDayBudget,
  calculatePlanTransitBudgets,
  researchHotelOptions,
} from "../lib/tripBudget";

const router: IRouter = Router();
const openAiModel = "gpt-5.6-luna";
const tripPlannerModel = "gemini-3.8-flash";
let directGeminiClient: GoogleGenAI | undefined;

function getDirectGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_GEMINI_API_KEY is not configured.");
  }
  directGeminiClient ??= new GoogleGenAI({ apiKey });
  return directGeminiClient;
}

function getProviderStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

async function allowAiRequest(userId: string): Promise<boolean> {
  const limit = await takeRateLimit("guide-ai:user", userId, 5, 60_000);
  return limit.allowed;
}

function readJsonContent(content: string | null | undefined): unknown {
  if (!content) {
    throw new Error("The AI response was empty.");
  }
  return JSON.parse(content) as unknown;
}

function addServerOwnedPlanFields(input: unknown, targetThb: number, dayCount: number): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return input;
  const record = input as Record<string, unknown>;
  if (!Array.isArray(record.days)) return input;
  const targetPerDay = Math.floor(targetThb / dayCount);
  return {
    ...record,
    hotelOptions: [],
    hotelResearchStatus: "unavailable",
    days: record.days.map((value) => {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
      return {
        ...(value as Record<string, unknown>),
        budget: {
          targetThb: targetPerDay,
          hotelThb: null,
          transitFareThb: null,
          knownCostThb: 0,
          remainingThb: null,
          status: "incomplete",
          transitStatus: "unavailable",
        },
      };
    }),
  };
}

async function requestJson(messages: Array<{ role: "system" | "user"; content: string }>): Promise<unknown> {
  const completion = await openai.chat.completions.create({
    model: openAiModel,
    max_completion_tokens: 8192,
    response_format: { type: "json_object" },
    messages,
  });
  return readJsonContent(completion.choices[0]?.message?.content);
}

async function requestTripPlanJson(
  messages: Array<{ role: "system" | "user"; content: string }>,
): Promise<unknown> {
  const systemInstruction = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const contents = messages
    .filter((message) => message.role === "user")
    .map((message) => ({
      role: "user" as const,
      parts: [{ text: message.content }],
    }));
  const request = {
    model: tripPlannerModel,
    contents,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
    },
  };
  let response: { text?: string | null } | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await getDirectGeminiClient().models.generateContent(request);
      break;
    } catch (error) {
      const status = getProviderStatus(error);
      const isTransientServerError = status === 500 || status === 502 || status === 503 || status === 504;
      if (!isTransientServerError || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 750 * 2 ** attempt));
    }
  }
  if (!response) throw new Error("The Gemini response was not available.");
  return readJsonContent(response.text);
}

router.post(
  "/guide/ai/plan",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const parsed = GenerateTripPlanBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    if (!(await allowAiRequest(userId))) {
      res.status(429).json({ error: "Please wait a minute before requesting another AI plan." });
      return;
    }

    try {
      const result = await requestTripPlanJson([
        {
          role: "system",
          content:
            "You are a careful Bangkok itinerary planner. Use only the supplied user-selected locations and curated guide places, keeping their exact IDs. Make the first stop the supplied origin, include every selected destination at least once, and group the route by practical geography. Return valid JSON matching {title:string,introduction:string,days:[{day:number,title:string,area:string,stops:[{placeId:string,title:string,time:string,reason:string,transitTip:string}]}]}. Include exactly the requested number of non-empty days in order. Use curated guide details for specific claims; for other locations, avoid unsupported claims about opening hours, ticket prices, availability, or what is currently operating. Give practical general transport suggestions, but do not invent precise routes, fares, travel times, live schedules, distances, or traffic. The THB budget is the user's total-trip target. Do not claim costs fit it; the server adds public lodging research and the site's rail fare formulas only when evidence and a route match are available. Tell the traveler to verify current hours, fares, and costs before setting off.",
        },
        {
          role: "user",
          content: JSON.stringify({
            request: parsed.data,
            selectedLocations: [parsed.data.origin, ...parsed.data.destinations],
            places: guideCatalog,
          }),
        },
      ]);
      const validated = validateGeneratedTripPlan(
        result,
        parsed.data,
        guideCatalog.map((place) => place.id),
        (input) => GenerateTripPlanResponse.parse(
          addServerOwnedPlanFields(input, parsed.data.budgetThb, parsed.data.days),
        ),
      );
      const hotelResearch = await researchHotelOptions(
        parsed.data,
        validated.days[0]?.area ?? "Bangkok",
        guideCatalog.filter((place) => place.category === "Hotels"),
      );
      const hotelOptions = hotelResearch.options;
      const transitBudgets = await calculatePlanTransitBudgets(
        parsed.data,
        validated.days,
        guideCatalog,
      );
      const dailyTargets = allocateDailyBudget(parsed.data.budgetThb, validated.days.length);
      const selectedHotel = hotelOptions
        .filter((option) => option.priceMatchedDates && option.stayTotalThb !== null)
        .sort((left, right) => (left.stayTotalThb ?? Number.MAX_SAFE_INTEGER) - (right.stayTotalThb ?? Number.MAX_SAFE_INTEGER))[0];
      const dailyHotelCosts = selectedHotel?.stayTotalThb === undefined || selectedHotel?.stayTotalThb === null
        ? validated.days.map(() => null)
        : allocateDailyBudget(selectedHotel.stayTotalThb, validated.days.length);
      const enriched = {
        ...validated,
        hotelOptions,
        hotelResearchStatus: hotelResearch.status,
        days: validated.days.map((day, index) => {
          const transit = transitBudgets[index] ?? { fareThb: null, status: "unavailable" as const };
          return {
            ...day,
            budget: buildDayBudget(
              dailyTargets[index]!,
              dailyHotelCosts[index] ?? null,
              transit.fareThb,
              transit.status,
            ),
          };
        }),
      };
      res.json(GenerateTripPlanResponse.parse(enriched));
    } catch (error) {
      req.log.error({ err: error }, "AI trip plan generation failed");
      if (getProviderStatus(error) === 429) {
        res.status(429).json({
          error: "Google Gemini reached a rate or quota limit. Please wait and try again later.",
        });
        return;
      }
      res.status(502).json({ error: "Could not generate a reliable itinerary right now." });
    }
  },
);

router.post(
  "/guide/ai/recommendations",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const parsed = GetPersonalizedRecommendationsBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    if (!(await allowAiRequest(userId))) {
      res.status(429).json({ error: "Please wait a minute before requesting more recommendations." });
      return;
    }

    try {
      const saved = new Set(parsed.data.savedPlaceIds);
      const candidates = guideCatalog.filter((place) => !saved.has(place.id));
      const result = await requestJson([
        {
          role: "system",
          content:
            "Recommend 3 to 5 Bangkok guide places based on traveler preferences and saved places. Choose only from the supplied candidates and use exact IDs. Return valid JSON {recommendations:[{placeId:string,reason:string}]}. Do not make up current prices, hours, or availability.",
        },
        {
          role: "user",
          content: JSON.stringify({
            preferences: parsed.data.preferences,
            savedPlaces: guideCatalog.filter((place) => saved.has(place.id)),
            candidates,
          }),
        },
      ]);
      const validated = GetPersonalizedRecommendationsResponse.parse(result);
      const allowed = new Set(candidates.map((place) => place.id));
      res.json({
        recommendations: validated.recommendations.filter((entry: { placeId: string }) =>
          allowed.has(entry.placeId),
        ),
      });
    } catch (error) {
      req.log.error({ err: error }, "AI recommendations failed");
      res.status(502).json({ error: "Could not generate recommendations right now." });
    }
  },
);

router.post(
  "/guide/ai/review-summary",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const parsed = SummarizePlaceReviewsBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const place = catalogById.get(parsed.data.placeId);
    if (!place) {
      res.status(404).json({ error: "Guide place not found." });
      return;
    }
    const reviews = await db
      .select({
        rating: reviewsTable.rating,
        body: reviewsTable.body,
      })
      .from(reviewsTable)
      .where(
        and(
          eq(reviewsTable.placeId, parsed.data.placeId),
          eq(reviewsTable.isHidden, false),
        ),
      )
      .orderBy(desc(reviewsTable.createdAt))
      .limit(50);

    if (reviews.length === 0) {
      res.json(
        SummarizePlaceReviewsResponse.parse({
          placeId: parsed.data.placeId,
          summary: null,
          reviewCount: 0,
          available: false,
        }),
      );
      return;
    }
    if (!(await allowAiRequest(userId))) {
      res.status(429).json({ error: "Please wait a minute before requesting another AI summary." });
      return;
    }

    try {
      const result = await requestJson([
        {
          role: "system",
          content:
            "Summarize the supplied traveler reviews in 2-3 neutral sentences. Separate recurring patterns from one-off opinions; mention that a small sample is not representative. Return JSON {summary:string}. Do not add facts not present in reviews.",
        },
        {
          role: "user",
          content: JSON.stringify({ place: place.name, reviews }),
        },
      ]);
      const summary = typeof result === "object" && result !== null && "summary" in result
        ? (result as { summary?: unknown }).summary
        : undefined;
      if (typeof summary !== "string" || !summary.trim()) {
        throw new Error("The AI response did not include a summary.");
      }
      res.json(
        SummarizePlaceReviewsResponse.parse({
          placeId: parsed.data.placeId,
          summary: summary.trim(),
          reviewCount: reviews.length,
          available: true,
        }),
      );
    } catch (error) {
      req.log.error({ err: error }, "AI review summary failed");
      res.status(502).json({ error: "Could not summarize reviews right now." });
    }
  },
);

export default router;
