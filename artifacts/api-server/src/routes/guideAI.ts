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
import { db, reviewsTable } from "@workspace/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { requireAuth, requireUserId } from "../middlewares/auth";
import { catalogById, guideCatalog } from "../lib/guideCatalog";

const router: IRouter = Router();
const recentRequests = new Map<string, number[]>();
const model = "gpt-5.6-luna";

function allowAiRequest(userId: string): boolean {
  const now = Date.now();
  const recent = (recentRequests.get(userId) ?? []).filter(
    (timestamp) => now - timestamp < 60_000,
  );
  if (recent.length >= 5) {
    recentRequests.set(userId, recent);
    return false;
  }
  recent.push(now);
  recentRequests.set(userId, recent);
  return true;
}

function readJsonContent(content: string | null | undefined): unknown {
  if (!content) {
    throw new Error("The AI response was empty.");
  }
  return JSON.parse(content) as unknown;
}

async function requestJson(messages: Array<{ role: "system" | "user"; content: string }>): Promise<unknown> {
  const completion = await openai.chat.completions.create({
    model,
    max_completion_tokens: 8192,
    response_format: { type: "json_object" },
    messages,
  });
  return readJsonContent(completion.choices[0]?.message?.content);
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
    if (!allowAiRequest(userId)) {
      res.status(429).json({ error: "Please wait a minute before requesting another AI plan." });
      return;
    }

    try {
      const result = await requestJson([
        {
          role: "system",
          content:
            "You are a careful Bangkok itinerary planner. Use only the supplied guide places and exact place IDs. Return valid JSON matching {title:string,introduction:string,days:[{day:number,title:string,area:string,stops:[{placeId:string,title:string,time:string,reason:string,transitTip:string}]}]}. Include every requested day, group stops by practical geography, avoid implausible transit claims, and tell the traveler to check live hours/fares. Do not invent opening hours or prices.",
        },
        {
          role: "user",
          content: JSON.stringify({
            request: parsed.data,
            places: guideCatalog,
          }),
        },
      ]);
      const validated = GenerateTripPlanResponse.parse(result);
      const allowed = new Set(guideCatalog.map((place) => place.id));
      if (
        validated.days.some((day) =>
          day.stops.some((stop) => !allowed.has(stop.placeId)),
        )
      ) {
        res.status(502).json({ error: "The itinerary contained an unknown guide place. Please try again." });
        return;
      }
      res.json(validated);
    } catch (error) {
      req.log.error({ err: error }, "AI trip plan generation failed");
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
    if (!allowAiRequest(userId)) {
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
        recommendations: validated.recommendations.filter((entry) =>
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
    if (!allowAiRequest(userId)) {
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
