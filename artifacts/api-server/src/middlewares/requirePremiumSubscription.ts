import { and, desc, eq } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db, razorpayPaymentsTable, razorpaySubscriptionsTable } from "@workspace/db";
import { requireUserId } from "./auth";
import { hasVerifiedPremiumAccess } from "../lib/razorpaySecurity";

export async function requirePremiumSubscription(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireUserId(req);
    const [subscription] = await db.select({
      id: razorpaySubscriptionsTable.id,
      status: razorpaySubscriptionsTable.status,
      currentPeriodEndsAt: razorpaySubscriptionsTable.currentPeriodEndsAt,
    })
      .from(razorpaySubscriptionsTable)
      .where(and(
        eq(razorpaySubscriptionsTable.userId, userId),
        eq(razorpaySubscriptionsTable.status, "active"),
      ))
      .orderBy(desc(razorpaySubscriptionsTable.createdAt))
      .limit(1);
    const [successfulPayment] = subscription
      ? await db.select({ id: razorpayPaymentsTable.id })
        .from(razorpayPaymentsTable)
        .where(and(
          eq(razorpayPaymentsTable.subscriptionId, subscription.id),
          eq(razorpayPaymentsTable.userId, userId),
          eq(razorpayPaymentsTable.status, "captured"),
        ))
        .limit(1)
      : [];

    if (!subscription || !hasVerifiedPremiumAccess(
      subscription.status,
      subscription.currentPeriodEndsAt,
      Boolean(successfulPayment),
    )) {
      res.status(403).json({ error: "An active, verified subscription is required." });
      return;
    }
    next();
  } catch (error) {
    req.log.error({ err: error }, "Premium subscription access check failed");
    res.status(503).json({ error: "Premium access could not be checked right now." });
  }
}
