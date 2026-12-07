import { Router, type IRouter } from "express";
import {
  GetAdminAggregateAnalyticsQueryParams,
  GetAdminAggregateAnalyticsResponse,
} from "@workspace/api-zod";
import { readAggregateAnalytics } from "../lib/aggregateAnalytics";
import { normalizeAggregateAnalyticsDays } from "../lib/aggregateAnalyticsPolicy";
import { requireAdmin, requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/admin/analytics/aggregate", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const query = GetAdminAggregateAnalyticsQueryParams.safeParse({
    ...req.query,
    days: normalizeAggregateAnalyticsDays(req.query.days),
  });
  if (!query.success) {
    res.status(400).json({ error: "Choose a 7, 30, or 90 day reporting period." });
    return;
  }
  try {
    const report = await readAggregateAnalytics(query.data.days ?? 30);
    res.json(GetAdminAggregateAnalyticsResponse.parse(report));
  } catch (error) {
    req.log.error({ err: error }, "Aggregate admin analytics could not be loaded");
    res.status(503).json({ error: "Aggregate analytics are temporarily unavailable." });
  }
});

export default router;
