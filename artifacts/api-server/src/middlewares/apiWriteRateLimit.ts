import { getAuth } from "@clerk/express";
import type { NextFunction, Request, Response } from "express";
import { takeRateLimit } from "../lib/authSecurity";
import { isAllowedOrigin } from "../lib/originPolicy";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const WRITE_LIMIT = 120;
const WRITE_WINDOW_MS = 10 * 60 * 1000;

export async function apiWriteRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (
    !WRITE_METHODS.has(req.method) ||
    req.path === "/healthz" ||
    req.path.startsWith("/auth/") ||
    req.path === "/payments/razorpay/webhook"
  ) {
    next();
    return;
  }

  const origin = req.get("origin");
  if (origin && !isAllowedOrigin(origin)) {
    res.status(403).json({ error: "This request origin is not allowed." });
    return;
  }

  if (req.path === "/analytics/events" || req.path === "/analytics/forget") {
    next();
    return;
  }

  try {
    const userId = req.userId
      ?? (process.env.AUTH_PROVIDER === "firebase" ? null : getAuth(req).userId);
    const identity = userId ? `user:${userId}` : `ip:${req.ip || "unknown"}`;
    const limit = await takeRateLimit(
      userId ? "api:write:user" : "api:write:anonymous",
      identity,
      userId ? WRITE_LIMIT : 20,
      userId ? WRITE_WINDOW_MS : 10 * 60 * 1000,
    );

    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      res.status(429).json({ error: "Too many requests. Please wait and try again." });
      return;
    }

    next();
  } catch (error) {
    req.log.error({ err: error }, "API write rate limit could not be checked");
    res.status(503).json({ error: "This action is temporarily unavailable. Please try again." });
  }
}
