import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  db,
  razorpayPlanConfigsTable,
} from "@workspace/db";
import {
  getRazorpayCredentials,
  getRazorpayPlanConfiguration,
  type RazorpayCredentials,
  type RazorpayPlanConfiguration,
} from "./razorpaySecurity";

export interface RazorpayEntity {
  id?: string;
  plan_id?: string;
  subscription_id?: string | null;
  order_id?: string | null;
  status?: string;
  current_end?: number | null;
  amount?: number;
  currency?: string;
  created_at?: number;
  error_code?: string | null;
  error_description?: string | null;
  [key: string]: unknown;
}

interface RazorpayPlanEntity extends RazorpayEntity {
  id: string;
}

interface RazorpaySubscriptionEntity extends RazorpayEntity {
  id: string;
  plan_id: string;
  status: string;
}

export class RazorpayApiError extends Error {
  readonly httpStatus: number;
  readonly providerCode: string | null;

  constructor(httpStatus: number, providerCode: string | null) {
    super("The Razorpay request failed.");
    this.name = "RazorpayApiError";
    this.httpStatus = httpStatus;
    this.providerCode = providerCode;
  }
}

export function getPlanConfiguration(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPlanConfiguration | null {
  return getRazorpayPlanConfiguration(env);
}

export function getProviderCredentials(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayCredentials | null {
  return getRazorpayCredentials(env);
}

export async function ensureRazorpayPlan(
  config: RazorpayPlanConfiguration,
): Promise<{ planId: string; config: RazorpayPlanConfiguration }> {
  const configHash = createHash("sha256")
    .update(JSON.stringify({
      keyId: config.keyId,
      planName: config.planName,
      planDescription: config.planDescription,
      amountMinor: config.amountMinor,
      currency: config.currency,
      period: config.period,
      interval: config.interval,
    }))
    .digest("hex");

  const [cached] = await db.select({ planId: razorpayPlanConfigsTable.providerPlanId })
    .from(razorpayPlanConfigsTable)
    .where(eq(razorpayPlanConfigsTable.configHash, configHash))
    .limit(1);
  if (cached) return { planId: cached.planId, config };

  const plan = await razorpayRequest<RazorpayPlanEntity>(config, "/plans", {
    method: "POST",
    body: JSON.stringify({
      period: config.period,
      interval: config.interval,
      item: {
        name: config.planName,
        description: config.planDescription,
        amount: config.amountMinor,
        currency: config.currency,
      },
    }),
  });
  if (!plan.id || !/^plan_[A-Za-z0-9]{14}$/.test(plan.id)) {
    throw new Error("Razorpay returned an invalid plan identifier.");
  }

  await db.insert(razorpayPlanConfigsTable)
    .values({ configHash, providerPlanId: plan.id })
    .onConflictDoNothing();

  const [stored] = await db.select({ planId: razorpayPlanConfigsTable.providerPlanId })
    .from(razorpayPlanConfigsTable)
    .where(eq(razorpayPlanConfigsTable.configHash, configHash))
    .limit(1);
  if (!stored) throw new Error("The Razorpay plan could not be saved.");
  return { planId: stored.planId, config };
}

export async function createProviderSubscription(
  config: RazorpayPlanConfiguration,
  planId: string,
): Promise<RazorpaySubscriptionEntity> {
  return razorpayRequest<RazorpaySubscriptionEntity>(config, "/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      plan_id: planId,
      total_count: config.totalCycles,
      quantity: 1,
      customer_notify: true,
      notes: { application: "Bangkok Transit Guide" },
    }),
  });
}

export async function fetchProviderSubscription(
  config: RazorpayCredentials,
  subscriptionId: string,
): Promise<RazorpaySubscriptionEntity> {
  return razorpayRequest<RazorpaySubscriptionEntity>(
    config,
    `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "GET" },
  );
}

export async function fetchProviderPayment(
  config: RazorpayCredentials,
  paymentId: string,
): Promise<RazorpayEntity> {
  return razorpayRequest<RazorpayEntity>(
    config,
    `/payments/${encodeURIComponent(paymentId)}`,
    { method: "GET" },
  );
}

export async function createProviderOrder(
  config: RazorpayCredentials & {
    amountMinor: number;
    currency: string;
  },
  receipt: string,
  userId: string,
): Promise<RazorpayEntity> {
  return razorpayRequest<RazorpayEntity>(config, "/orders", {
    method: "POST",
    body: JSON.stringify({
      amount: config.amountMinor,
      currency: config.currency,
      receipt,
      notes: { application: "Bangkok Transit Guide", user_reference: createHash("sha256").update(userId).digest("hex") },
    }),
  });
}

export async function cancelProviderSubscription(
  config: RazorpayCredentials,
  subscriptionId: string,
  cancelAtCycleEnd: boolean,
): Promise<RazorpaySubscriptionEntity> {
  return razorpayRequest<RazorpaySubscriptionEntity>(
    config,
    `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({ cancel_at_cycle_end: cancelAtCycleEnd }),
    },
  );
}

async function razorpayRequest<T extends RazorpayEntity>(
  config: RazorpayCredentials,
  path: string,
  init: RequestInit,
): Promise<T> {
  const authorization = Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64");
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Basic ${authorization}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || !isRecord(payload)) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    throw new RazorpayApiError(
      response.status,
      typeof error?.code === "string" ? error.code : null,
    );
  }
  return payload as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
