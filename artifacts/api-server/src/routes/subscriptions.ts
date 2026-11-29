import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  metroDailyUsageTable,
  metroUsageRequestsTable,
  razorpayPaymentsTable,
  razorpaySubscriptionsTable,
  razorpayWebhookEventsTable,
} from "@workspace/db";
import {
  CancelCurrentSubscriptionParams,
  CancelCurrentSubscriptionResponse,
  CreateSubscriptionResponse,
  GetCurrentSubscriptionResponse,
  GetSubscriptionConfigResponse,
  RecordMetroCalculationUsageBody,
  ReceiveRazorpayWebhookResponse,
  VerifySubscriptionCheckoutBody,
  VerifySubscriptionCheckoutResponse,
} from "@workspace/api-zod";
import { optionalAuth, requireAuth, requireUserId } from "../middlewares/auth";
import {
  epochSecondsToDate,
  getRazorpayPlanDetails,
  hasVerifiedPremiumAccess,
  isValidCheckoutSignature,
  isValidWebhookSignature,
  mapPaymentStatus,
  mapSubscriptionStatus,
  subscriptionBelongsToUser,
  webhookDedupeKey,
} from "../lib/razorpaySecurity";
import {
  cancelProviderSubscription,
  createProviderSubscription,
  ensureRazorpayPlan,
  fetchProviderPayment,
  fetchProviderSubscription,
  getPlanConfiguration,
  getProviderCredentials,
  RazorpayApiError,
} from "../lib/razorpayProvider";
import {
  FREE_METRO_CALCULATIONS_PER_DAY,
  METRO_VISITOR_COOKIE,
  METRO_VISITOR_COOKIE_MAX_AGE_MS,
  createSignedMetroVisitorId,
  getBangkokUsageDate,
  getMetroUsageDecision,
  getMetroUsageRetentionCutoff,
  getNextBangkokMidnight,
  hashMetroIdentity,
  hashMetroSubject,
  verifySignedMetroVisitorId,
} from "../lib/metroQuotaSecurity";

const router: IRouter = Router();
const METRO_USAGE_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
let lastMetroUsageCleanupAt = 0;

router.post("/subscriptions/metro-usage", optionalAuth, async (req, res): Promise<void> => {
  const parsed = RecordMetroCalculationUsageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "A valid usage request identifier is required." });
    return;
  }
  const { requestId } = parsed.data;

  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    res.status(503).json({ error: "Metro usage limits could not be checked. Please try again." });
    return;
  }

  const visitorId = getOrCreateMetroVisitorId(req, res, secret);
  const visitorHash = hashMetroSubject("visitor", visitorId, secret);
  const accountHash = req.userId ? hashMetroSubject("account", req.userId, secret) : null;
  const identityHash = hashMetroIdentity(
    accountHash ? [visitorHash, accountHash] : [visitorHash],
    secret,
  );
  const usageDate = getBangkokUsageDate();
  const resetsAt = getNextBangkokMidnight(usageDate);
  const retentionCutoff = getMetroUsageRetentionCutoff(usageDate);
  const shouldCleanupOldMetroUsage = Date.now() - lastMetroUsageCleanupAt >= METRO_USAGE_CLEANUP_INTERVAL_MS;
  if (shouldCleanupOldMetroUsage) lastMetroUsageCleanupAt = Date.now();
  const subjects = [
    { type: "visitor" as const, hash: visitorHash },
    ...(accountHash ? [{ type: "account" as const, hash: accountHash }] : []),
  ].sort((left, right) => `${left.type}:${left.hash}`.localeCompare(`${right.type}:${right.hash}`));

  try {
    const result = await db.transaction(async (tx) => {
      for (const subject of subjects) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${subject.type}:${subject.hash}`}, 0))`);
      }

      const [duplicate] = await tx.select()
        .from(metroUsageRequestsTable)
        .where(and(
          eq(metroUsageRequestsTable.requestId, requestId),
          eq(metroUsageRequestsTable.identityHash, identityHash),
        ))
        .limit(1);
      if (duplicate) {
        return {
          allowed: duplicate.allowed,
          premium: duplicate.premium,
          used: duplicate.used,
          limit: FREE_METRO_CALCULATIONS_PER_DAY,
          remaining: duplicate.remaining,
          resetsAt: duplicate.resetsAt,
        };
      }

      if (shouldCleanupOldMetroUsage) {
        await tx.delete(metroDailyUsageTable)
          .where(lt(metroDailyUsageTable.usageDate, retentionCutoff));
        await tx.delete(metroUsageRequestsTable)
          .where(lt(metroUsageRequestsTable.usageDate, retentionCutoff));
      }

      const premium = accountHash
        ? await hasCurrentPremiumAccess(tx, req.userId!)
        : false;
      if (premium) {
        const decision = getMetroUsageDecision(0, true);
        await tx.insert(metroUsageRequestsTable).values({
          requestId,
          identityHash,
          usageDate,
          ...decision,
          resetsAt,
        });
        return {
          ...decision,
          limit: FREE_METRO_CALCULATIONS_PER_DAY,
          resetsAt,
        };
      }

      const counts = await tx.select({
        subjectType: metroDailyUsageTable.subjectType,
        useCount: metroDailyUsageTable.useCount,
      })
        .from(metroDailyUsageTable)
        .where(and(
          eq(metroDailyUsageTable.usageDate, usageDate),
          or(
            and(
              eq(metroDailyUsageTable.subjectType, "visitor"),
              eq(metroDailyUsageTable.subjectHash, visitorHash),
            ),
            ...(accountHash ? [and(
              eq(metroDailyUsageTable.subjectType, "account"),
              eq(metroDailyUsageTable.subjectHash, accountHash),
            )] : []),
          ),
        ));
      const usedBefore = counts.reduce((max, row) => Math.max(max, row.useCount), 0);
      const decision = getMetroUsageDecision(usedBefore, false);
      const { allowed, used } = decision;
      if (allowed) {
        for (const subject of subjects) {
          await tx.insert(metroDailyUsageTable)
            .values({
              subjectType: subject.type,
              subjectHash: subject.hash,
              usageDate,
              useCount: used,
            })
            .onConflictDoUpdate({
              target: [
                metroDailyUsageTable.subjectType,
                metroDailyUsageTable.subjectHash,
                metroDailyUsageTable.usageDate,
              ],
              set: { useCount: used, updatedAt: new Date() },
            });
        }
      }

      await tx.insert(metroUsageRequestsTable).values({
        requestId,
        identityHash,
        usageDate,
        allowed,
        premium: false,
        used,
        remaining: decision.remaining,
        resetsAt,
      });
      return {
        ...decision,
        limit: FREE_METRO_CALCULATIONS_PER_DAY,
        resetsAt,
      };
    });

    res.json({
      ...result,
      resetsAt: result.resetsAt.toISOString(),
    });
  } catch (error) {
    req.log.error({ err: error }, "Metro daily usage could not be checked");
    res.status(503).json({ error: "Metro usage limits could not be checked. Please try again." });
  }
});

router.get("/subscriptions/config", (_req, res): void => {
  const config = getPlanConfiguration();
  const planDetails = getRazorpayPlanDetails();
  const isLiveMode = process.env.RAZORPAY_MODE?.trim().toLowerCase() === "live";
  const previewIsTestOnly = process.env.NODE_ENV !== "production" && !isLiveMode;
  res.json(GetSubscriptionConfigResponse.parse({
    checkoutAvailable: config !== null,
    testModeOnly: !isLiveMode,
    planName: planDetails?.planName ?? null,
    planDescription: planDetails?.planDescription ?? null,
    amountMinor: planDetails?.amountMinor ?? null,
    currency: planDetails?.currency ?? null,
    period: planDetails?.period ?? null,
    interval: planDetails?.interval ?? null,
    totalCycles: planDetails?.totalCycles ?? null,
    unavailableReason: config
      ? null
      : previewIsTestOnly
        ? "This development preview does not take live payments. Live checkout is available on the published site after its Production settings are published."
        : "Razorpay checkout is not fully configured for this environment yet.",
  }));
});

router.post("/subscriptions", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const config = getPlanConfiguration();
  if (!config) {
    res.status(409).json({ error: "Razorpay checkout is not configured for this environment yet." });
    return;
  }

  try {
    const [activeSubscription] = await db.select()
      .from(razorpaySubscriptionsTable)
      .where(and(
        eq(razorpaySubscriptionsTable.userId, userId),
        eq(razorpaySubscriptionsTable.status, "active"),
        or(
          isNull(razorpaySubscriptionsTable.currentPeriodEndsAt),
          gt(razorpaySubscriptionsTable.currentPeriodEndsAt, new Date()),
        ),
      ))
      .orderBy(desc(razorpaySubscriptionsTable.createdAt))
      .limit(1);
    if (activeSubscription) {
      res.status(409).json({ error: "Your account already has an active subscription." });
      return;
    }

    const { planId } = await ensureRazorpayPlan(config);
    const providerSubscription = await createProviderSubscription(config, planId);
    if (!providerSubscription.id || providerSubscription.plan_id !== planId) {
      req.log.error({ providerStatus: providerSubscription.status ?? "unknown" }, "Razorpay created a subscription with unexpected details");
      res.status(503).json({ error: "A subscription could not be started. Please try again." });
      return;
    }

    const [subscription] = await db.insert(razorpaySubscriptionsTable)
      .values({
        userId,
        providerSubscriptionId: providerSubscription.id,
        providerPlanId: planId,
        planName: config.planName,
        planDescription: config.planDescription,
        amountMinor: config.amountMinor,
        currency: config.currency,
        period: config.period,
        interval: config.interval,
        totalCycles: config.totalCycles,
        status: mapSubscriptionStatus(providerSubscription.status ?? "created"),
        currentPeriodEndsAt: epochSecondsToDate(providerSubscription.current_end),
      })
      .returning();

    res.status(201).json(CreateSubscriptionResponse.parse({
      localSubscriptionId: subscription.id,
      razorpaySubscriptionId: subscription.providerSubscriptionId,
      keyId: config.keyId,
      planName: subscription.planName,
      planDescription: subscription.planDescription,
      amountMinor: subscription.amountMinor,
      currency: subscription.currency,
      period: subscription.period,
      interval: subscription.interval,
      totalCycles: subscription.totalCycles,
    }));
  } catch (error) {
    logProviderError(req, error, "Razorpay subscription could not be created");
    res.status(503).json({ error: "Subscription checkout is temporarily unavailable." });
  }
});

router.post("/subscriptions/verify", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const parsed = VerifySubscriptionCheckoutBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid Razorpay Checkout response." });
    return;
  }

  const input = parsed.data;
  const [subscription] = await db.select()
    .from(razorpaySubscriptionsTable)
    .where(eq(razorpaySubscriptionsTable.providerSubscriptionId, input.razorpaySubscriptionId))
    .limit(1);
  if (!subscription || !subscriptionBelongsToUser(subscription.userId, userId)) {
    res.status(404).json({ error: "Subscription was not found for this account." });
    return;
  }

  const credentials = getProviderCredentials();
  if (!credentials) {
    res.status(503).json({ error: "Payment verification is not configured for this environment." });
    return;
  }
  if (!isValidCheckoutSignature(
    input.razorpayPaymentId,
    input.razorpaySubscriptionId,
    input.razorpaySignature,
    credentials.keySecret,
  )) {
    res.status(400).json({ error: "Razorpay could not verify this payment response." });
    return;
  }

  try {
    const [providerSubscription, providerPayment] = await Promise.all([
      fetchProviderSubscription(credentials, subscription.providerSubscriptionId),
      fetchProviderPayment(credentials, input.razorpayPaymentId),
    ]);
    if (
      providerSubscription.id !== subscription.providerSubscriptionId
      || providerSubscription.plan_id !== subscription.providerPlanId
      || providerPayment.id !== input.razorpayPaymentId
      || providerPayment.subscription_id !== subscription.providerSubscriptionId
    ) {
      res.status(400).json({ error: "Razorpay payment details do not match this subscription." });
      return;
    }

    const status = mapSubscriptionStatus(providerSubscription.status);
    const currentPeriodEndsAt = epochSecondsToDate(providerSubscription.current_end)
      ?? subscription.currentPeriodEndsAt;
    const paymentStatus = mapPaymentStatus(providerPayment.status);
    const paymentAmount = typeof providerPayment.amount === "number"
      && Number.isSafeInteger(providerPayment.amount)
      && providerPayment.amount >= 0
      ? providerPayment.amount
      : subscription.amountMinor;
    const paymentCurrency = typeof providerPayment.currency === "string"
      && /^[A-Za-z]{3}$/.test(providerPayment.currency)
      ? providerPayment.currency.toUpperCase()
      : subscription.currency;

    const [updatedSubscription] = await db.transaction(async (tx) => {
      await tx.insert(razorpayPaymentsTable)
        .values({
          subscriptionId: subscription.id,
          userId,
          providerPaymentId: input.razorpayPaymentId,
          amountMinor: paymentAmount,
          currency: paymentCurrency,
          status: paymentStatus,
        })
        .onConflictDoUpdate({
          target: razorpayPaymentsTable.providerPaymentId,
          set: { amountMinor: paymentAmount, currency: paymentCurrency, status: paymentStatus },
        });

      return tx.update(razorpaySubscriptionsTable)
        .set({ status, currentPeriodEndsAt, updatedAt: new Date() })
        .where(and(
          eq(razorpaySubscriptionsTable.id, subscription.id),
          eq(razorpaySubscriptionsTable.userId, userId),
        ))
        .returning();
    });

    const hasPremiumAccess = hasVerifiedPremiumAccess(
      updatedSubscription.status,
      updatedSubscription.currentPeriodEndsAt,
      paymentStatus === "captured",
    );
    res.json(VerifySubscriptionCheckoutResponse.parse({
      verified: true,
      hasPremiumAccess,
      status: updatedSubscription.status,
      message: hasPremiumAccess
        ? "Your subscription is active."
        : paymentStatus !== "captured"
          ? "The checkout response is verified, but Razorpay has not confirmed a captured payment. Premium access remains locked."
          : "The payment is captured. Premium access will begin when Razorpay confirms the subscription is active.",
    }));
  } catch (error) {
    logProviderError(req, error, "Razorpay Checkout verification could not be completed");
    res.status(503).json({ error: "Payment verification is temporarily unavailable." });
  }
});

router.get("/subscriptions/current", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const [subscription] = await db.select()
    .from(razorpaySubscriptionsTable)
    .where(eq(razorpaySubscriptionsTable.userId, userId))
    .orderBy(desc(razorpaySubscriptionsTable.createdAt))
    .limit(1);

  if (!subscription) {
    res.json(GetCurrentSubscriptionResponse.parse({ subscription: null, payments: [] }));
    return;
  }

  const payments = await db.select()
    .from(razorpayPaymentsTable)
    .where(and(
      eq(razorpayPaymentsTable.subscriptionId, subscription.id),
      eq(razorpayPaymentsTable.userId, userId),
    ))
    .orderBy(desc(razorpayPaymentsTable.createdAt))
    .limit(20);
  const [successfulPayment] = await db.select({ id: razorpayPaymentsTable.id })
    .from(razorpayPaymentsTable)
    .where(and(
      eq(razorpayPaymentsTable.subscriptionId, subscription.id),
      eq(razorpayPaymentsTable.userId, userId),
      eq(razorpayPaymentsTable.status, "captured"),
    ))
    .limit(1);

  res.json(GetCurrentSubscriptionResponse.parse({
    subscription: toCurrentSubscription(subscription, Boolean(successfulPayment)),
    payments: payments.map((payment) => ({
      id: payment.id,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      status: payment.status,
      createdAt: payment.createdAt,
    })),
  }));
});

router.post("/subscriptions/:id/cancel", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const params = CancelCurrentSubscriptionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid subscription identifier." });
    return;
  }

  const [subscription] = await db.select()
    .from(razorpaySubscriptionsTable)
    .where(eq(razorpaySubscriptionsTable.id, params.data.id))
    .limit(1);
  if (!subscription || !subscriptionBelongsToUser(subscription.userId, userId)) {
    res.status(404).json({ error: "Subscription was not found for this account." });
    return;
  }
  if (["cancelled", "completed", "expired"].includes(subscription.status)) {
    res.status(409).json({ error: "This subscription has already ended." });
    return;
  }

  const credentials = getProviderCredentials();
  if (!credentials) {
    res.status(503).json({ error: "Subscription management is not configured for this environment." });
    return;
  }

  const cancelAtCycleEnd = subscription.status === "active";
  try {
    const providerSubscription = await cancelProviderSubscription(
      credentials,
      subscription.providerSubscriptionId,
      cancelAtCycleEnd,
    );
    const providerStatus = mapSubscriptionStatus(providerSubscription.status);
    const status = providerStatus === "unknown"
      ? cancelAtCycleEnd ? subscription.status : "cancelled"
      : providerStatus;
    const currentPeriodEndsAt = epochSecondsToDate(providerSubscription.current_end)
      ?? subscription.currentPeriodEndsAt;
    const [updated] = await db.update(razorpaySubscriptionsTable)
      .set({
        status,
        currentPeriodEndsAt,
        cancelAtCycleEnd: cancelAtCycleEnd && status === "active",
        updatedAt: new Date(),
      })
      .where(and(
        eq(razorpaySubscriptionsTable.id, subscription.id),
        eq(razorpaySubscriptionsTable.userId, userId),
      ))
      .returning();

    const [successfulPayment] = await db.select({ id: razorpayPaymentsTable.id })
      .from(razorpayPaymentsTable)
      .where(and(
        eq(razorpayPaymentsTable.subscriptionId, updated.id),
        eq(razorpayPaymentsTable.userId, userId),
        eq(razorpayPaymentsTable.status, "captured"),
      ))
      .limit(1);
    res.json(CancelCurrentSubscriptionResponse.parse(
      toCurrentSubscription(updated, Boolean(successfulPayment)),
    ));
  } catch (error) {
    logProviderError(req, error, "Razorpay subscription cancellation failed");
    res.status(503).json({ error: "Subscription cancellation is temporarily unavailable." });
  }
});

router.post("/payments/razorpay/webhook", async (req, res): Promise<void> => {
  if (!Buffer.isBuffer(req.body)) {
    res.status(400).json({ error: "Expected the raw Razorpay webhook body." });
    return;
  }
  const credentials = getProviderCredentials();
  if (!credentials) {
    res.status(503).json({ error: "Razorpay webhook verification is not configured." });
    return;
  }

  const rawBody = req.body as Buffer;
  const signature = req.get("x-razorpay-signature") ?? "";
  if (!isValidWebhookSignature(rawBody, signature, credentials.webhookSecret)) {
    res.status(400).json({ error: "Invalid Razorpay webhook signature." });
    return;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString("utf8")) as unknown;
  } catch {
    res.status(400).json({ error: "Invalid Razorpay webhook payload." });
    return;
  }
  if (!isRecord(payload) || typeof payload.event !== "string" || payload.event.length > 64) {
    res.status(400).json({ error: "Invalid Razorpay webhook event." });
    return;
  }

  const eventType = payload.event;
  const eventId = webhookDedupeKey(req.get("x-razorpay-event-id"), rawBody);
  try {
    const accepted = await db.transaction(async (tx) => {
      await tx.insert(razorpayWebhookEventsTable)
        .values({ eventId, eventType })
        .onConflictDoNothing();
      const [savedEvent] = await tx.select()
        .from(razorpayWebhookEventsTable)
        .where(eq(razorpayWebhookEventsTable.eventId, eventId))
        .for("update")
        .limit(1);
      if (!savedEvent || savedEvent.processedAt) return false;

      await processWebhookPayload(tx, payload, eventType);
      await tx.update(razorpayWebhookEventsTable)
        .set({ processedAt: new Date() })
        .where(eq(razorpayWebhookEventsTable.eventId, eventId));
      return true;
    });

    res.status(200).json(ReceiveRazorpayWebhookResponse.parse({
      received: true,
      duplicate: !accepted,
    }));
  } catch (error) {
    req.log.error({ err: error, eventType }, "Razorpay webhook could not be processed");
    res.status(503).json({ error: "Webhook processing is temporarily unavailable." });
  }
});

async function processWebhookPayload(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  payload: Record<string, unknown>,
  eventType: string,
): Promise<void> {
  const subscriptionEntity = nestedEntity(payload, "subscription");
  const paymentEntity = nestedEntity(payload, "payment");
  const providerSubscriptionId = stringValue(subscriptionEntity?.id)
    ?? stringValue(paymentEntity?.subscription_id);

  if (!providerSubscriptionId) return;
  const [subscription] = await tx.select()
    .from(razorpaySubscriptionsTable)
    .where(eq(razorpaySubscriptionsTable.providerSubscriptionId, providerSubscriptionId))
    .limit(1);
  if (!subscription) return;

  let nextStatus = statusForWebhook(eventType, subscriptionEntity?.status);
  if (eventType === "payment.failed" && nextStatus === "unknown") nextStatus = "pending";

  if (nextStatus !== "unknown") {
    const currentPeriodEndsAt = epochSecondsToDate(subscriptionEntity?.current_end)
      ?? subscription.currentPeriodEndsAt;
    const ended = ["cancelled", "completed", "expired"].includes(nextStatus);
    await tx.update(razorpaySubscriptionsTable)
      .set({
        status: nextStatus,
        currentPeriodEndsAt,
        cancelAtCycleEnd: ended ? false : subscription.cancelAtCycleEnd,
        lastWebhookAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(razorpaySubscriptionsTable.id, subscription.id));
  } else {
    await tx.update(razorpaySubscriptionsTable)
      .set({ lastWebhookAt: new Date(), updatedAt: new Date() })
      .where(eq(razorpaySubscriptionsTable.id, subscription.id));
  }

  const paymentId = stringValue(paymentEntity?.id);
  const amountMinor = paymentEntity?.amount;
  const currency = paymentEntity?.currency;
  if (
    paymentId
    && typeof amountMinor === "number"
    && Number.isSafeInteger(amountMinor)
    && amountMinor >= 0
    && typeof currency === "string"
    && /^[A-Za-z]{3}$/.test(currency)
  ) {
    await tx.insert(razorpayPaymentsTable)
      .values({
        subscriptionId: subscription.id,
        userId: subscription.userId,
        providerPaymentId: paymentId,
        amountMinor,
        currency: currency.toUpperCase(),
        status: eventType === "payment.failed"
          ? "failed"
          : mapPaymentStatus(paymentEntity?.status),
      })
      .onConflictDoUpdate({
        target: razorpayPaymentsTable.providerPaymentId,
        set: {
          amountMinor,
          currency: currency.toUpperCase(),
          status: eventType === "payment.failed"
            ? "failed"
            : mapPaymentStatus(paymentEntity?.status),
          updatedAt: new Date(),
        },
      });
  }
}

function statusForWebhook(eventType: string, providerStatus: unknown) {
  switch (eventType) {
    case "subscription.authenticated": return "authenticated" as const;
    case "subscription.activated":
    case "subscription.charged":
    case "subscription.resumed": return "active" as const;
    case "subscription.pending": return "pending" as const;
    case "subscription.halted": return "halted" as const;
    case "subscription.paused": return "paused" as const;
    case "subscription.cancelled": return "cancelled" as const;
    case "subscription.completed": return "completed" as const;
    case "subscription.expired": return "expired" as const;
    case "payment.failed": {
      const providerMappedStatus = mapSubscriptionStatus(providerStatus);
      return providerMappedStatus === "unknown" ? "pending" as const : providerMappedStatus;
    }
    case "subscription.updated": return mapSubscriptionStatus(providerStatus);
    default: return "unknown" as const;
  }
}

function toCurrentSubscription(
  subscription: typeof razorpaySubscriptionsTable.$inferSelect,
  hasSuccessfulPayment: boolean,
) {
  return {
    id: subscription.id,
    planName: subscription.planName,
    status: subscription.status,
    amountMinor: subscription.amountMinor,
    currency: subscription.currency,
    period: subscription.period,
    interval: subscription.interval,
    totalCycles: subscription.totalCycles,
    currentPeriodEndsAt: subscription.currentPeriodEndsAt,
    cancelAtCycleEnd: subscription.cancelAtCycleEnd,
    hasPremiumAccess: hasVerifiedPremiumAccess(
      subscription.status,
      subscription.currentPeriodEndsAt,
      hasSuccessfulPayment,
    ),
    createdAt: subscription.createdAt,
  };
}

function getOrCreateMetroVisitorId(
  req: import("express").Request,
  res: import("express").Response,
  secret: string,
): string {
  const existing = verifySignedMetroVisitorId(req.cookies?.[METRO_VISITOR_COOKIE], secret);
  if (existing) return existing;

  const created = createSignedMetroVisitorId(secret);
  res.cookie(METRO_VISITOR_COOKIE, created.cookieValue, {
    httpOnly: true,
    secure: req.secure || process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/subscriptions/metro-usage",
    maxAge: METRO_VISITOR_COOKIE_MAX_AGE_MS,
  });
  return created.id;
}

async function hasCurrentPremiumAccess(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: string,
): Promise<boolean> {
  const [subscription] = await tx.select()
    .from(razorpaySubscriptionsTable)
    .where(and(
      eq(razorpaySubscriptionsTable.userId, userId),
      eq(razorpaySubscriptionsTable.status, "active"),
      or(
        isNull(razorpaySubscriptionsTable.currentPeriodEndsAt),
        gt(razorpaySubscriptionsTable.currentPeriodEndsAt, new Date()),
      ),
    ))
    .orderBy(desc(razorpaySubscriptionsTable.createdAt))
    .limit(1);
  if (!subscription) return false;

  const [successfulPayment] = await tx.select({ id: razorpayPaymentsTable.id })
    .from(razorpayPaymentsTable)
    .where(and(
      eq(razorpayPaymentsTable.subscriptionId, subscription.id),
      eq(razorpayPaymentsTable.userId, userId),
      eq(razorpayPaymentsTable.status, "captured"),
    ))
    .limit(1);
  return hasVerifiedPremiumAccess(
    subscription.status,
    subscription.currentPeriodEndsAt,
    Boolean(successfulPayment),
  );
}

function nestedEntity(payload: Record<string, unknown>, key: "subscription" | "payment"): Record<string, unknown> | null {
  const payloadContainer = payload.payload;
  if (!isRecord(payloadContainer)) return null;
  const entityContainer = payloadContainer[key];
  if (!isRecord(entityContainer)) return null;
  const entity = entityContainer.entity;
  return isRecord(entity) ? entity : null;
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function logProviderError(req: import("express").Request, error: unknown, message: string): void {
  if (error instanceof RazorpayApiError) {
    req.log.error({ providerStatus: error.httpStatus, providerCode: error.providerCode }, message);
    return;
  }
  req.log.error({ err: error }, message);
}

export default router;
