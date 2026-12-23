import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { Router, type IRouter, type RequestHandler } from "express";
import {
  db,
  razorpayPremiumPassesTable,
  razorpayPremiumPassPaymentsTable,
} from "@workspace/db";
import {
  CreatePremiumPassBody,
  CreatePremiumPassResponse,
  GetCurrentPremiumPassResponse,
  GetPremiumPassConfigResponse,
  VerifyPremiumPassCheckoutBody,
  VerifyPremiumPassCheckoutResponse,
} from "@workspace/api-zod";
import { hasAdminAccess, requireAuth, requireUserId } from "../middlewares/auth";
import {
  getRazorpayPremiumPassConfiguration,
  getRazorpayPremiumPassOffers,
  getRazorpayInternationalPremiumPassConfiguration,
  getRazorpayInternationalPremiumPassDetails,
  getRazorpayPremiumPassDetails,
  hasVerifiedPremiumPassAccess,
  isValidOrderCheckoutSignature,
  mapPaymentStatus,
  type PremiumPassDuration,
  type RazorpayPremiumPassConfiguration,
} from "../lib/razorpaySecurity";
import {
  createProviderOrder,
  fetchProviderPayment,
  getProviderCredentials,
  RazorpayApiError,
} from "../lib/razorpayProvider";

const router: IRouter = Router();
const PASS_ACCESS_DURATION_MS_PER_DAY = 24 * 60 * 60 * 1000;
const PENDING_ORDER_REUSE_MS = 30 * 60 * 1000;

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

router.get("/premium-passes/config", (_req, res): void => {
  const config = getRazorpayPremiumPassConfiguration();
  const offers = getRazorpayPremiumPassOffers();
  const details = getRazorpayPremiumPassDetails();
  const internationalConfig = getRazorpayInternationalPremiumPassConfiguration();
  const internationalDetails = getRazorpayInternationalPremiumPassDetails();
  const isLiveMode = process.env.RAZORPAY_MODE?.trim().toLowerCase() === "live";
  const previewIsTestOnly = process.env.NODE_ENV !== "production" && !isLiveMode;
  const internationalEnabled = process.env.RAZORPAY_PREMIUM_PASS_INTERNATIONAL_ENABLED === "true";
  const internationalUnavailableReason = internationalConfig
    ? null
    : !internationalDetails
      ? "International PayPal pricing is not configured."
      : !internationalEnabled
        ? "Link and activate PayPal in Razorpay before enabling international checkout."
        : "International PayPal checkout requires an approved Live Razorpay account.";
  res.json(GetPremiumPassConfigResponse.parse({
    checkoutAvailable: config !== null,
    testModeOnly: !isLiveMode,
    offers,
    planName: details?.planName ?? null,
    planDescription: details?.planDescription ?? null,
    amountMinor: details?.amountMinor ?? null,
    currency: details?.currency ?? null,
    durationDays: details?.durationDays ?? null,
    unavailableReason: config
      ? null
      : previewIsTestOnly
        ? "This development preview does not take live payments. Live checkout is available on the published site after its Production settings are published."
        : "Razorpay checkout is not fully configured for this environment yet.",
    internationalCheckoutAvailable: internationalConfig !== null,
    internationalAmountMinor: internationalDetails?.amountMinor ?? null,
    internationalCurrency: internationalDetails?.currency ?? null,
    internationalDurationDays: internationalDetails?.durationDays ?? null,
    internationalUnavailableReason,
  }));
});

function createPassOrderHandler(
  getConfig: (durationDays: PremiumPassDuration) => RazorpayPremiumPassConfiguration | null,
  unavailableMessage: string,
  logMessage: string,
): RequestHandler {
  return async (req, res): Promise<void> => {
    const userId = requireUserId(req);
    const parsedSelection = CreatePremiumPassBody.safeParse(req.body ?? { durationDays: 7 });
    if (!parsedSelection.success) {
      res.status(400).json({ error: "Choose a valid Premium pass duration." });
      return;
    }

    try {
      if (await hasAdminAccess(userId)) {
        res.status(409).json({ error: "Admin accounts already have Premium access. No pass purchase is needed." });
        return;
      }

      const config = getConfig(parsedSelection.data.durationDays);
      if (!config) {
        res.status(409).json({ error: unavailableMessage });
        return;
      }

      const now = new Date();
      const [activePass] = await db.select()
        .from(razorpayPremiumPassesTable)
        .where(and(
          eq(razorpayPremiumPassesTable.userId, userId),
          eq(razorpayPremiumPassesTable.status, "captured"),
          gt(razorpayPremiumPassesTable.expiresAt, now),
        ))
        .orderBy(desc(razorpayPremiumPassesTable.expiresAt))
        .limit(1);

      if (activePass && activePass.expiresAt && activePass.startsAt) {
        returnPassConflict(res, activePass.expiresAt);
        return;
      }

      const [pendingPass] = await db.select()
        .from(razorpayPremiumPassesTable)
        .where(and(
          eq(razorpayPremiumPassesTable.userId, userId),
          eq(razorpayPremiumPassesTable.status, "created"),
          eq(razorpayPremiumPassesTable.amountMinor, config.amountMinor),
          eq(razorpayPremiumPassesTable.currency, config.currency),
          eq(razorpayPremiumPassesTable.durationDays, config.durationDays),
          gt(razorpayPremiumPassesTable.createdAt, new Date(now.getTime() - PENDING_ORDER_REUSE_MS)),
        ))
        .orderBy(desc(razorpayPremiumPassesTable.createdAt))
        .limit(1);

      if (pendingPass) {
        res.status(201).json(CreatePremiumPassResponse.parse({
          premiumPassId: pendingPass.id,
          orderId: pendingPass.providerOrderId,
          keyId: config.keyId,
          planName: pendingPass.planName,
          planDescription: pendingPass.planDescription,
          amountMinor: pendingPass.amountMinor,
          currency: pendingPass.currency,
          durationDays: pendingPass.durationDays,
        }));
        return;
      }

      const receipt = `btg_${randomUUID()}`;
      const providerOrder = await createProviderOrder(config, receipt, userId);
      if (
        typeof providerOrder.id !== "string"
        || !/^order_[A-Za-z0-9]{14}$/.test(providerOrder.id)
        || providerOrder.amount !== config.amountMinor
        || providerOrder.currency !== config.currency
        || providerOrder.status !== "created"
      ) {
        req.log.error({ providerStatus: providerOrder.status ?? "unknown" }, "Razorpay created an order with unexpected details");
        res.status(503).json({ error: "A Premium pass checkout could not be started. Please try again." });
        return;
      }

      const [pass] = await db.insert(razorpayPremiumPassesTable)
        .values({
          userId,
          providerOrderId: providerOrder.id,
          planName: config.planName,
          planDescription: config.planDescription,
          amountMinor: config.amountMinor,
          currency: config.currency,
          durationDays: config.durationDays,
          status: "created",
        })
        .returning();

      res.status(201).json(CreatePremiumPassResponse.parse({
        premiumPassId: pass.id,
        orderId: pass.providerOrderId,
        keyId: config.keyId,
        planName: pass.planName,
        planDescription: pass.planDescription,
        amountMinor: pass.amountMinor,
        currency: pass.currency,
        durationDays: pass.durationDays,
      }));
    } catch (error) {
      logProviderError(req, error, logMessage);
      res.status(503).json({ error: "Checkout is temporarily unavailable. Please try again." });
    }
  };
}

router.post("/premium-passes", requireAuth, createPassOrderHandler(
  (durationDays) => getRazorpayPremiumPassConfiguration(process.env, durationDays),
  "This Premium pass is not configured for this environment yet.",
  "Razorpay Premium pass order could not be created",
));
router.post("/premium-passes/international", requireAuth, createPassOrderHandler(
  () => getRazorpayInternationalPremiumPassConfiguration(),
  "PayPal checkout is not enabled for this account yet.",
  "Razorpay international Premium pass order could not be created",
));

router.post("/premium-passes/verify", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  const parsed = VerifyPremiumPassCheckoutBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid Razorpay Checkout response." });
    return;
  }

  const input = parsed.data;
  const [pass] = await db.select()
    .from(razorpayPremiumPassesTable)
    .where(eq(razorpayPremiumPassesTable.providerOrderId, input.razorpayOrderId))
    .limit(1);
  if (!pass || pass.userId !== userId) {
    res.status(404).json({ error: "This payment order was not found for your account." });
    return;
  }

  const credentials = getProviderCredentials();
  if (!credentials) {
    res.status(503).json({ error: "Payment verification is not configured for this environment." });
    return;
  }
  if (!isValidOrderCheckoutSignature(
    input.razorpayOrderId,
    input.razorpayPaymentId,
    input.razorpaySignature,
    credentials.keySecret,
  )) {
    res.status(400).json({ error: "Razorpay could not verify this payment response." });
    return;
  }

  try {
    const payment = await fetchProviderPayment(credentials, input.razorpayPaymentId);
    if (
      payment.id !== input.razorpayPaymentId
      || payment.order_id !== pass.providerOrderId
      || payment.amount !== pass.amountMinor
      || payment.currency !== pass.currency
    ) {
      res.status(400).json({ error: "Razorpay payment details do not match this Premium pass." });
      return;
    }

    const paymentStatus = mapPaymentStatus(payment.status);
    const updated = await recordPaymentStatus(pass.id, userId, {
      paymentId: input.razorpayPaymentId,
      amountMinor: payment.amount,
      currency: payment.currency,
      status: paymentStatus,
    });
    const hasPremiumAccess = hasVerifiedPremiumPassAccess(
      updated.status,
      updated.startsAt,
      updated.expiresAt,
    );

    res.json(VerifyPremiumPassCheckoutResponse.parse({
      verified: true,
      hasPremiumAccess,
      status: updated.status,
      expiresAt: updated.expiresAt,
      message: hasPremiumAccess
        ? "Your one-time payment is confirmed. Premium access ends automatically after the pass period."
        : paymentStatus === "captured"
          ? "Payment is confirmed. Refresh your pass status shortly."
          : "The payment is not captured yet. Premium access remains locked until Razorpay confirms it.",
    }));
  } catch (error) {
    logProviderError(req, error, "Razorpay Premium pass payment verification could not be completed");
    res.status(503).json({ error: "Payment verification is temporarily unavailable." });
  }
});

router.get("/premium-passes/current", requireAuth, async (req, res): Promise<void> => {
  const userId = requireUserId(req);
  let adminAccess: boolean;
  try {
    adminAccess = await hasAdminAccess(userId);
  } catch (error) {
    req.log.error({ err: error }, "Premium admin access could not be checked");
    res.status(503).json({ error: "Premium access could not be checked right now." });
    return;
  }
  const passes = await db.select()
    .from(razorpayPremiumPassesTable)
    .where(eq(razorpayPremiumPassesTable.userId, userId))
    .orderBy(desc(razorpayPremiumPassesTable.createdAt))
    .limit(20);
  const payments = await db.select()
    .from(razorpayPremiumPassPaymentsTable)
    .where(eq(razorpayPremiumPassPaymentsTable.userId, userId))
    .orderBy(desc(razorpayPremiumPassPaymentsTable.createdAt))
    .limit(20);
  const now = new Date();
  const active = passes.find((pass) => hasVerifiedPremiumPassAccess(
    pass.status,
    pass.startsAt,
    pass.expiresAt,
    now,
  ));
  const selected = active ?? passes[0] ?? null;

  res.json(GetCurrentPremiumPassResponse.parse({
    adminAccess,
    pass: selected ? toCurrentPremiumPass(selected, now) : null,
    payments: payments.map((payment) => ({
      id: payment.id,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      status: payment.status,
      createdAt: payment.createdAt,
    })),
  }));
});

export async function processPremiumPassWebhook(
  tx: DbTransaction,
  payload: Record<string, unknown>,
  eventType: string,
): Promise<boolean> {
  if (eventType !== "payment.captured" && eventType !== "payment.failed") return false;
  const payment = nestedPaymentEntity(payload);
  const orderId = stringValue(payment?.order_id);
  const paymentId = stringValue(payment?.id);
  const amountMinor = payment?.amount;
  const currency = payment?.currency;
  if (
    !orderId
    || !paymentId
    || typeof amountMinor !== "number"
    || !Number.isSafeInteger(amountMinor)
    || amountMinor < 1
    || typeof currency !== "string"
    || !/^[A-Za-z]{3}$/.test(currency)
  ) return false;

  const [pass] = await tx.select()
    .from(razorpayPremiumPassesTable)
    .where(eq(razorpayPremiumPassesTable.providerOrderId, orderId))
    .limit(1);
  if (!pass || pass.amountMinor !== amountMinor || pass.currency !== currency.toUpperCase()) return false;

  await recordPaymentStatus(pass.id, pass.userId, {
    paymentId,
    amountMinor,
    currency: currency.toUpperCase(),
    status: eventType === "payment.failed" ? "failed" : "captured",
  }, tx);
  return true;
}

async function recordPaymentStatus(
  passId: number,
  userId: string,
  payment: {
    paymentId: string;
    amountMinor: number;
    currency: string;
    status: "created" | "authorized" | "captured" | "failed" | "refunded" | "unknown";
  },
  transaction?: DbTransaction,
) {
  if (transaction) return applyStatusInTransaction(transaction, passId, userId, payment);
  return db.transaction((tx) => applyStatusInTransaction(tx, passId, userId, payment));
}

async function applyStatusInTransaction(
  tx: DbTransaction,
  passId: number,
  userId: string,
  payment: {
    paymentId: string;
    amountMinor: number;
    currency: string;
    status: "created" | "authorized" | "captured" | "failed" | "refunded" | "unknown";
  },
) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
  const [pass] = await tx.select()
    .from(razorpayPremiumPassesTable)
    .where(and(
      eq(razorpayPremiumPassesTable.id, passId),
      eq(razorpayPremiumPassesTable.userId, userId),
    ))
    .for("update")
    .limit(1);
  if (!pass) throw new Error("Premium pass payment record was not found.");

  const [existingPayment] = await tx.select()
    .from(razorpayPremiumPassPaymentsTable)
    .where(eq(razorpayPremiumPassPaymentsTable.providerPaymentId, payment.paymentId))
    .for("update")
    .limit(1);
  if (existingPayment && existingPayment.premiumPassId !== pass.id) {
    throw new Error("Razorpay payment was already associated with another Premium pass.");
  }
  const persistedPaymentStatus = existingPayment?.status === "captured"
    && payment.status !== "captured"
    ? "captured"
    : payment.status;
  await tx.insert(razorpayPremiumPassPaymentsTable)
    .values({
      premiumPassId: pass.id,
      userId,
      providerPaymentId: payment.paymentId,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      status: persistedPaymentStatus,
    })
    .onConflictDoUpdate({
      target: razorpayPremiumPassPaymentsTable.providerPaymentId,
      set: {
        status: persistedPaymentStatus,
        updatedAt: new Date(),
      },
    });

  if (pass.status === "captured" && pass.providerPaymentId === payment.paymentId) return pass;
  if (pass.status === "captured" && persistedPaymentStatus !== "captured") return pass;

  let startsAt = pass.startsAt;
  let expiresAt = pass.expiresAt;
  if (persistedPaymentStatus === "captured") {
    const now = new Date();
    const [currentAccess] = await tx.select({ expiresAt: razorpayPremiumPassesTable.expiresAt })
      .from(razorpayPremiumPassesTable)
      .where(and(
        eq(razorpayPremiumPassesTable.userId, userId),
        eq(razorpayPremiumPassesTable.status, "captured"),
        gt(razorpayPremiumPassesTable.expiresAt, now),
      ))
      .orderBy(desc(razorpayPremiumPassesTable.expiresAt))
      .limit(1)
      .for("update");
    startsAt = currentAccess?.expiresAt && currentAccess.expiresAt > now
      ? currentAccess.expiresAt
      : now;
    expiresAt = new Date(startsAt.getTime() + pass.durationDays * PASS_ACCESS_DURATION_MS_PER_DAY);
  }

  const [updated] = await tx.update(razorpayPremiumPassesTable)
    .set({
      providerPaymentId: payment.paymentId,
      status: payment.status,
      startsAt,
      expiresAt,
      lastWebhookAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(
      eq(razorpayPremiumPassesTable.id, passId),
      eq(razorpayPremiumPassesTable.userId, userId),
    ))
    .returning();
  return updated;
}

function toCurrentPremiumPass(
  pass: typeof razorpayPremiumPassesTable.$inferSelect,
  now: Date,
) {
  return {
    id: pass.id,
    planName: pass.planName,
    status: pass.status,
    amountMinor: pass.amountMinor,
    currency: pass.currency,
    durationDays: pass.durationDays,
    startsAt: pass.startsAt,
    expiresAt: pass.expiresAt,
    hasPremiumAccess: hasVerifiedPremiumPassAccess(
      pass.status,
      pass.startsAt,
      pass.expiresAt,
      now,
    ),
    createdAt: pass.createdAt,
  };
}

function returnPassConflict(res: import("express").Response, expiresAt: Date): void {
  res.status(409).json({
    error: `Premium is already active until ${expiresAt.toISOString()}.`,
  });
}

function nestedPaymentEntity(payload: Record<string, unknown>): Record<string, unknown> | null {
  const payloadContainer = payload.payload;
  if (!isRecord(payloadContainer)) return null;
  const paymentContainer = payloadContainer.payment;
  if (!isRecord(paymentContainer)) return null;
  const payment = paymentContainer.entity;
  return isRecord(payment) ? payment : null;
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
