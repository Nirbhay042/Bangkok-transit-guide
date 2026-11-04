import { Router, type IRouter } from "express";
import {
  SubmitSiteFeedbackResponse,
  SubmitSiteFeedbackBody,
} from "@workspace/api-zod";
import { db, siteFeedbackTable } from "@workspace/db";
import { takeRateLimit } from "../lib/authSecurity";

const router: IRouter = Router();

router.post("/feedback", async (req, res): Promise<void> => {
  const parsed = SubmitSiteFeedbackBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a 1–5 star rating or write a short comment." });
    return;
  }

  const rating = parsed.data.rating;
  const comment = parsed.data.comment?.trim() ?? "";
  if (rating === undefined && !comment) {
    res.status(400).json({ error: "Choose a rating or add a comment before submitting." });
    return;
  }

  try {
    const limit = await takeRateLimit(
      "site-feedback",
      req.ip || req.socket.remoteAddress || "unknown",
      5,
      60 * 60 * 1000,
    );
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Too many submissions. Please try again later." });
      return;
    }

    const [entry] = await db
      .insert(siteFeedbackTable)
      .values({
        rating: rating ?? null,
        comment: comment || null,
      })
      .returning({
        id: siteFeedbackTable.id,
        createdAt: siteFeedbackTable.createdAt,
      });

    res.status(201).json(
      SubmitSiteFeedbackResponse.parse({
        id: entry.id,
        createdAt: entry.createdAt.toISOString(),
      }),
    );
  } catch (error) {
    req.log.error({ err: error }, "Site feedback could not be saved");
    res.status(503).json({ error: "Feedback is temporarily unavailable. Please try again." });
  }
});

export default router;
