import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SUBSCRIPTION_STATUSES = [
  "created",
  "authenticated",
  "active",
  "pending",
  "halted",
  "paused",
  "cancelled",
  "completed",
  "expired",
  "unknown",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export type SubscriptionPeriod = "weekly" | "monthly" | "yearly";
export type RazorpayMode = "test" | "live";

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  mode: RazorpayMode;
}

export interface RazorpayPlanConfiguration extends RazorpayCredentials {
  planName: string;
  planDescription: string;
  amountMinor: number;
  currency: string;
  period: SubscriptionPeriod;
  interval: number;
  totalCycles: number;
}

export interface RazorpayPlanDetails {
  planName: string;
  planDescription: string;
  amountMinor: number;
  currency: string;
  period: SubscriptionPeriod;
  interval: number;
  totalCycles: number;
}

export interface RazorpayPremiumPassConfiguration extends RazorpayCredentials {
  planName: string;
  planDescription: string;
  amountMinor: number;
  currency: string;
  durationDays: number;
}

export interface RazorpayPremiumPassDetails {
  planName: string;
  planDescription: string;
  amountMinor: number;
  currency: string;
  durationDays: number;
}

export const PREMIUM_PASS_DURATIONS = [7, 14] as const;
export type PremiumPassDuration = (typeof PREMIUM_PASS_DURATIONS)[number];

export function getRazorpayPremiumPassConfiguration(
  env: NodeJS.ProcessEnv = process.env,
  durationDays: PremiumPassDuration = 7,
): RazorpayPremiumPassConfiguration | null {
  const credentials = getRazorpayCredentials(env);
  const details = getRazorpayPremiumPassOfferDetails(durationDays, env);
  if (!credentials || !details) return null;
  return { ...credentials, ...details };
}

export function getRazorpayPremiumPassOffers(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPremiumPassDetails[] {
  return PREMIUM_PASS_DURATIONS
    .map((durationDays) => getRazorpayPremiumPassOfferDetails(durationDays, env))
    .filter((offer): offer is RazorpayPremiumPassDetails => offer !== null);
}

export function getRazorpayPremiumPassOfferDetails(
  durationDays: PremiumPassDuration,
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPremiumPassDetails | null {
  const basePlanName = env.RAZORPAY_PLAN_NAME?.trim() ?? "";
  const planName = basePlanName.replace(/\b7[- ]Day\b/iu, `${durationDays}-Day`);
  const planDescription = env.RAZORPAY_PREMIUM_PASS_DESCRIPTION?.trim()
    || env.RAZORPAY_PLAN_DESCRIPTION?.trim()
    || "";
  const amountValue = durationDays === 7
    ? env.RAZORPAY_PREMIUM_PASS_AMOUNT_MINOR?.trim() || env.RAZORPAY_PLAN_AMOUNT_MINOR
    : env.RAZORPAY_PREMIUM_PASS_14_DAY_AMOUNT_MINOR?.trim();
  const amountMinor = Number(amountValue);
  const currency = (
    env.RAZORPAY_PREMIUM_PASS_CURRENCY?.trim()
    || env.RAZORPAY_PLAN_CURRENCY
    || ""
  ).toUpperCase();
  if (
    !basePlanName
    || !planDescription
    || !Number.isSafeInteger(amountMinor)
    || amountMinor < 1
    || !/^[A-Z]{3}$/.test(currency)
  ) {
    return null;
  }
  return {
    planName: planName.slice(0, 120),
    planDescription: planDescription.slice(0, 240),
    amountMinor,
    currency,
    durationDays,
  };
}

export function getRazorpayInternationalPremiumPassConfiguration(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPremiumPassConfiguration | null {
  if (env.RAZORPAY_PREMIUM_PASS_INTERNATIONAL_ENABLED !== "true") return null;
  const credentials = getRazorpayCredentials(env);
  const details = getRazorpayInternationalPremiumPassDetails(env);
  if (!credentials || credentials.mode !== "live" || !details) return null;
  return { ...credentials, ...details };
}

export function getRazorpayPremiumPassDetails(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPremiumPassDetails | null {
  const planName = env.RAZORPAY_PLAN_NAME?.trim() ?? "";
  const planDescription = env.RAZORPAY_PREMIUM_PASS_DESCRIPTION?.trim()
    || env.RAZORPAY_PLAN_DESCRIPTION?.trim()
    || "";
  const amountMinor = Number(
    env.RAZORPAY_PREMIUM_PASS_AMOUNT_MINOR?.trim()
    || env.RAZORPAY_PLAN_AMOUNT_MINOR,
  );
  const currency = (
    env.RAZORPAY_PREMIUM_PASS_CURRENCY?.trim()
    || env.RAZORPAY_PLAN_CURRENCY
    || ""
  ).toUpperCase();
  const durationDays = Number(env.RAZORPAY_PASS_DURATION_DAYS);

  if (
    !planName
    || !planDescription
    || !Number.isSafeInteger(amountMinor)
    || amountMinor < 1
    || !/^[A-Z]{3}$/.test(currency)
    || !Number.isSafeInteger(durationDays)
    || durationDays < 1
    || durationDays > 365
  ) {
    return null;
  }

  return {
    planName: planName.slice(0, 120),
    planDescription: planDescription.slice(0, 240),
    amountMinor,
    currency,
    durationDays,
  };
}

export function getRazorpayInternationalPremiumPassDetails(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPremiumPassDetails | null {
  const baseDetails = getRazorpayPremiumPassDetails(env);
  const amountMinor = Number(env.RAZORPAY_PREMIUM_PASS_INTERNATIONAL_AMOUNT_MINOR?.trim());
  const currency = env.RAZORPAY_PREMIUM_PASS_INTERNATIONAL_CURRENCY?.trim().toUpperCase() ?? "";
  const planDescription = env.RAZORPAY_PREMIUM_PASS_INTERNATIONAL_DESCRIPTION?.trim() ?? "";

  if (
    !baseDetails
    || !Number.isSafeInteger(amountMinor)
    || amountMinor < 1
    || currency !== "USD"
    || !planDescription
  ) {
    return null;
  }

  return {
    ...baseDetails,
    planDescription: planDescription.slice(0, 240),
    amountMinor,
    currency,
  };
}

export function isRazorpayTestKeyId(keyId: string | undefined): boolean {
  return typeof keyId === "string" && /^rzp_test_[A-Za-z0-9]+$/.test(keyId.trim());
}

export function isRazorpayLiveKeyId(keyId: string | undefined): boolean {
  return typeof keyId === "string" && /^rzp_live_[A-Za-z0-9]+$/.test(keyId.trim());
}

export function getRazorpayPlanConfiguration(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPlanConfiguration | null {
  const credentials = getRazorpayCredentials(env);
  const planDetails = getRazorpayPlanDetails(env);
  if (!credentials || !planDetails) return null;

  return { ...credentials, ...planDetails };
}

export function getRazorpayPlanDetails(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayPlanDetails | null {
  const planName = env.RAZORPAY_PLAN_NAME?.trim() ?? "";
  const planDescription = env.RAZORPAY_PLAN_DESCRIPTION?.trim() ?? "";
  const amountMinor = Number(env.RAZORPAY_PLAN_AMOUNT_MINOR);
  const currency = env.RAZORPAY_PLAN_CURRENCY?.trim().toUpperCase() ?? "";
  const period = env.RAZORPAY_PLAN_PERIOD?.trim() as SubscriptionPeriod | undefined;
  const interval = Number(env.RAZORPAY_PLAN_INTERVAL);
  const totalCycles = Number(env.RAZORPAY_SUBSCRIPTION_TOTAL_CYCLES);

  if (
    !planName
    || !planDescription
    || !Number.isSafeInteger(amountMinor)
    || amountMinor < 1
    || !/^[A-Z]{3}$/.test(currency)
    || (period !== "weekly" && period !== "monthly" && period !== "yearly")
    || !Number.isSafeInteger(interval)
    || interval < 1
    || interval > 12
    || !Number.isSafeInteger(totalCycles)
    || totalCycles < 2
    || !Number.isSafeInteger(amountMinor * totalCycles)
  ) {
    return null;
  }

  return {
    planName: planName.slice(0, 120),
    planDescription: planDescription.slice(0, 240),
    amountMinor,
    currency,
    period,
    interval,
    totalCycles,
  };
}

export function getRazorpayCredentials(
  env: NodeJS.ProcessEnv = process.env,
): RazorpayCredentials | null {
  const configuredMode = env.RAZORPAY_MODE?.trim().toLowerCase() || "test";
  const mode: RazorpayMode | null = configuredMode === "test"
    ? "test"
    : configuredMode === "live"
      && env.NODE_ENV === "production"
      && env.RAZORPAY_LIVE_CHECKOUT_APPROVED === "true"
      ? "live"
      : null;
  const keyId = env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keySecret = env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "";
  const keyMatchesMode = mode === "test"
    ? isRazorpayTestKeyId(keyId)
    : mode === "live"
      ? isRazorpayLiveKeyId(keyId)
      : false;
  if (!mode || !keyMatchesMode || !keySecret || !webhookSecret) return null;
  return { keyId, keySecret, webhookSecret, mode };
}

export function isValidCheckoutSignature(
  paymentId: string,
  subscriptionId: string,
  signature: string,
  keySecret: string,
): boolean {
  return isValidHmac(`${paymentId}|${subscriptionId}`, signature, keySecret);
}

export function isValidOrderCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean {
  return isValidHmac(`${orderId}|${paymentId}`, signature, keySecret);
}

export function isValidWebhookSignature(
  rawBody: Buffer,
  signature: string,
  webhookSecret: string,
): boolean {
  return isValidHmac(rawBody, signature, webhookSecret);
}

function isValidHmac(
  payload: string | Buffer,
  signature: string,
  secret: string,
): boolean {
  if (!/^[a-f\d]{64}$/i.test(signature) || !secret) return false;
  const supplied = Buffer.from(signature, "hex");
  const expected = createHmac("sha256", secret).update(payload).digest();
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function webhookDedupeKey(eventId: string | undefined, rawBody: Buffer): string {
  const normalizedEventId = eventId?.trim();
  if (normalizedEventId && /^[A-Za-z0-9_-]{1,128}$/.test(normalizedEventId)) {
    return normalizedEventId;
  }
  return createHash("sha256").update(rawBody).digest("hex");
}

export function mapSubscriptionStatus(value: unknown): SubscriptionStatus {
  if (
    typeof value === "string"
    && SUBSCRIPTION_STATUSES.includes(value as SubscriptionStatus)
  ) {
    return value as SubscriptionStatus;
  }
  if (value === "resumed") return "active";
  return "unknown";
}

export function hasVerifiedPremiumAccess(
  status: SubscriptionStatus | string,
  currentPeriodEndsAt: Date | null,
  hasSuccessfulPayment: boolean,
  now = new Date(),
): boolean {
  return status === "active"
    && hasSuccessfulPayment
    && currentPeriodEndsAt !== null
    && currentPeriodEndsAt.getTime() > now.getTime();
}

export function hasVerifiedPremiumPassAccess(
  status: string,
  startsAt: Date | null,
  expiresAt: Date | null,
  now = new Date(),
): boolean {
  return status === "captured"
    && startsAt !== null
    && startsAt.getTime() <= now.getTime()
    && expiresAt !== null
    && expiresAt.getTime() > now.getTime();
}

export function subscriptionBelongsToUser(
  subscriptionUserId: string,
  authenticatedUserId: string,
): boolean {
  return Boolean(subscriptionUserId) && subscriptionUserId === authenticatedUserId;
}

export function epochSecondsToDate(value: unknown): Date | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    return null;
  }
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function mapPaymentStatus(value: unknown): "created" | "authorized" | "captured" | "failed" | "refunded" | "unknown" {
  if (
    value === "created"
    || value === "authorized"
    || value === "captured"
    || value === "failed"
    || value === "refunded"
  ) {
    return value;
  }
  return "unknown";
}
