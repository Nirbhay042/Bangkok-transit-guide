import type { NextFunction, Request, Response } from "express";
import { takeRateLimit } from "../lib/authSecurity";
import { getPublicDataRateLimitRule } from "../lib/publicDataRateLimitPolicy";

export async function publicDataRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const rule = getPublicDataRateLimitRule(req.method, req.path);
  if (!rule) {
    next();
    return;
  }

  try {
    const identity = req.ip || "unknown";
    const limits = [
      { scope: "all-directories", maximum: 60, windowMs: 60_000 },
      rule,
    ];

    for (const limit of limits) {
      const result = await takeRateLimit(
        `public-data:${limit.scope}`,
        identity,
        limit.maximum,
        limit.windowMs,
      );
      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        res.setHeader("RateLimit-Limit", String(limit.maximum));
        res.setHeader("RateLimit-Remaining", "0");
        res.status(429).json({ error: "Too many data requests. Please wait and try again." });
        return;
      }
    }

    next();
  } catch (error) {
    req.log.error({ err: error, scope: rule.scope }, "Public data rate limit could not be checked");
    res.status(503).json({ error: "This information is temporarily unavailable. Please try again." });
  }
}
