import { and, desc, eq, gt, lte } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db, razorpayPremiumPassesTable } from "@workspace/db";
import { requireUserId } from "./auth";
import { hasVerifiedPremiumPassAccess } from "../lib/razorpaySecurity";

export async function requirePremiumSubscription(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireUserId(req);
    const [premiumPass] = await db.select({
      status: razorpayPremiumPassesTable.status,
      startsAt: razorpayPremiumPassesTable.startsAt,
      expiresAt: razorpayPremiumPassesTable.expiresAt,
    })
      .from(razorpayPremiumPassesTable)
      .where(and(
        eq(razorpayPremiumPassesTable.userId, userId),
        eq(razorpayPremiumPassesTable.status, "captured"),
        lte(razorpayPremiumPassesTable.startsAt, new Date()),
        gt(razorpayPremiumPassesTable.expiresAt, new Date()),
      ))
      .orderBy(desc(razorpayPremiumPassesTable.expiresAt))
      .limit(1);

    if (!premiumPass || !hasVerifiedPremiumPassAccess(
      premiumPass.status,
      premiumPass.startsAt,
      premiumPass.expiresAt,
    )) {
      res.status(403).json({ error: "An active, verified Premium pass is required." });
      return;
    }
    next();
  } catch (error) {
    req.log.error({ err: error }, "Premium subscription access check failed");
    res.status(503).json({ error: "Premium access could not be checked right now." });
  }
}
