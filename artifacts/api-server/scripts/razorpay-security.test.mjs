import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

const {
  getRazorpayPlanConfiguration,
  getRazorpayPlanDetails,
  getRazorpayPremiumPassConfiguration,
  getRazorpayPremiumPassDetails,
  getRazorpayPremiumPassOffers,
  getRazorpayInternationalPremiumPassConfiguration,
  getRazorpayInternationalPremiumPassDetails,
  getRazorpayCredentials,
  hasVerifiedPremiumAccess,
  hasVerifiedPremiumPassAccess,
  isRazorpayLiveKeyId,
  isRazorpayTestKeyId,
  isValidCheckoutSignature,
  isValidOrderCheckoutSignature,
  isValidWebhookSignature,
  mapPaymentStatus,
  mapSubscriptionStatus,
  subscriptionBelongsToUser,
  webhookDedupeKey,
} = await import("../src/lib/razorpaySecurity.ts");

const validConfig = {
  RAZORPAY_KEY_ID: "rzp_test_0123456789AbCd",
  RAZORPAY_KEY_SECRET: "test-key-secret",
  RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
  RAZORPAY_PLAN_NAME: "Test subscription",
  RAZORPAY_PLAN_DESCRIPTION: "A test-only entitlement",
  RAZORPAY_PLAN_AMOUNT_MINOR: "9900",
  RAZORPAY_PLAN_CURRENCY: "INR",
  RAZORPAY_PLAN_PERIOD: "monthly",
  RAZORPAY_PLAN_INTERVAL: "1",
  RAZORPAY_SUBSCRIPTION_TOTAL_CYCLES: "12",
};

test("Razorpay configuration defaults safely to Test Mode and rejects live keys", () => {
  assert.equal(isRazorpayTestKeyId(validConfig.RAZORPAY_KEY_ID), true);
  assert.equal(isRazorpayTestKeyId("rzp_live_0123456789AbCd"), false);
  assert.equal(isRazorpayTestKeyId("rzp_test_"), false);
  assert.equal(isRazorpayLiveKeyId("rzp_live_0123456789AbCd"), true);
  assert.equal(isRazorpayLiveKeyId("rzp_test_0123456789AbCd"), false);
  assert.equal(getRazorpayPlanConfiguration(validConfig)?.totalCycles, 12);
  assert.equal(getRazorpayPlanConfiguration({
    ...validConfig,
    RAZORPAY_PLAN_PERIOD: "weekly",
  })?.period, "weekly");
  assert.equal(getRazorpayPlanConfiguration({
    ...validConfig,
    RAZORPAY_PLAN_PERIOD: "weekly",
    RAZORPAY_PLAN_CURRENCY: "USD",
    RAZORPAY_PLAN_AMOUNT_MINOR: "130",
    RAZORPAY_SUBSCRIPTION_TOTAL_CYCLES: "5200",
  })?.totalCycles, 5200);
  assert.equal(getRazorpayPlanConfiguration({
    ...validConfig,
    RAZORPAY_KEY_ID: "rzp_live_0123456789AbCd",
  }), null);
  assert.equal(getRazorpayCredentials({
    ...validConfig,
    RAZORPAY_MODE: "live",
    NODE_ENV: "development",
    RAZORPAY_KEY_ID: "rzp_live_0123456789AbCd",
  }), null);
  assert.equal(getRazorpayPlanConfiguration({
    ...validConfig,
    RAZORPAY_SUBSCRIPTION_TOTAL_CYCLES: "",
  }), null);
  assert.equal(getRazorpayPlanConfiguration({
    ...validConfig,
    RAZORPAY_SUBSCRIPTION_TOTAL_CYCLES: "1",
  }), null);
});

test("subscription offer details remain visible when payment credentials are unavailable", () => {
  const offer = getRazorpayPlanDetails({
    RAZORPAY_PLAN_NAME: "Bangkok Transit Guide Premium",
    RAZORPAY_PLAN_DESCRIPTION: "Premium removes the daily Metro page feature limit.",
    RAZORPAY_PLAN_AMOUNT_MINOR: "130",
    RAZORPAY_PLAN_CURRENCY: "USD",
    RAZORPAY_PLAN_PERIOD: "weekly",
    RAZORPAY_PLAN_INTERVAL: "1",
    RAZORPAY_SUBSCRIPTION_TOTAL_CYCLES: "119",
  });

  assert.equal(offer?.planName, "Bangkok Transit Guide Premium");
  assert.equal(offer?.amountMinor, 130);
  assert.equal(offer?.currency, "USD");
  assert.equal(offer?.period, "weekly");
  assert.equal(offer?.totalCycles, 119);
});

test("one-time Premium pass details remain available without checkout credentials", () => {
  const offer = getRazorpayPremiumPassDetails({
    RAZORPAY_PLAN_NAME: "Bangkok Transit Guide Premium 7-Day Pass",
    RAZORPAY_PREMIUM_PASS_DESCRIPTION: "One-time $1.99 payment. No recurring charges.",
    RAZORPAY_PREMIUM_PASS_AMOUNT_MINOR: "199",
    RAZORPAY_PREMIUM_PASS_CURRENCY: "USD",
    RAZORPAY_PLAN_AMOUNT_MINOR: "130",
    RAZORPAY_PLAN_CURRENCY: "USD",
    RAZORPAY_PASS_DURATION_DAYS: "7",
  });
  assert.equal(offer?.amountMinor, 199);
  assert.equal(offer?.currency, "USD");
  assert.equal(offer?.durationDays, 7);
  assert.match(offer?.planDescription ?? "", /\$1\.99/u);
  assert.equal(getRazorpayPremiumPassConfiguration({
    ...validConfig,
    RAZORPAY_PREMIUM_PASS_AMOUNT_MINOR: "199",
    RAZORPAY_PREMIUM_PASS_CURRENCY: "USD",
    RAZORPAY_PASS_DURATION_DAYS: "7",
  })?.amountMinor, 199);
  assert.equal(getRazorpayPremiumPassDetails({
    RAZORPAY_PLAN_NAME: "Invalid",
    RAZORPAY_PLAN_DESCRIPTION: "Invalid duration",
    RAZORPAY_PLAN_AMOUNT_MINOR: "130",
    RAZORPAY_PLAN_CURRENCY: "USD",
    RAZORPAY_PASS_DURATION_DAYS: "0",
  }), null);
  assert.equal(getRazorpayPremiumPassDetails({
    RAZORPAY_PLAN_NAME: "Legacy pass",
    RAZORPAY_PLAN_DESCRIPTION: "Legacy config fallback",
    RAZORPAY_PLAN_AMOUNT_MINOR: "130",
    RAZORPAY_PLAN_CURRENCY: "USD",
    RAZORPAY_PASS_DURATION_DAYS: "7",
  })?.amountMinor, 130);
});

test("Premium pass offers use server-owned prices for the 7-day and 14-day choices", () => {
  const env = {
    ...validConfig,
    RAZORPAY_PLAN_NAME: "Bangkok Transit Guide Premium 7-Day Pass",
    RAZORPAY_PREMIUM_PASS_DESCRIPTION: "One-time payment. Access expires automatically; no recurring charges.",
    RAZORPAY_PREMIUM_PASS_AMOUNT_MINOR: "9900",
    RAZORPAY_PREMIUM_PASS_CURRENCY: "INR",
    RAZORPAY_PASS_DURATION_DAYS: "7",
    RAZORPAY_PREMIUM_PASS_14_DAY_AMOUNT_MINOR: "14900",
  };
  const offers = getRazorpayPremiumPassOffers(env);

  assert.deepEqual(
    offers.map(({ durationDays, amountMinor, currency }) => ({ durationDays, amountMinor, currency })),
    [
      { durationDays: 7, amountMinor: 9900, currency: "INR" },
      { durationDays: 14, amountMinor: 14900, currency: "INR" },
    ],
  );
  assert.equal(offers[1].planName, "Bangkok Transit Guide Premium 14-Day Pass");
  assert.equal(getRazorpayPremiumPassConfiguration(env, 14)?.amountMinor, 14900);
  assert.equal(getRazorpayPremiumPassConfiguration(env, 14)?.durationDays, 14);
  assert.equal(getRazorpayPremiumPassOffers({
    ...env,
    RAZORPAY_PREMIUM_PASS_14_DAY_AMOUNT_MINOR: "0",
  }).length, 1);
});

test("international Premium pass stays USD-priced and requires enabled Live PayPal", () => {
  const internationalOffer = {
    ...validConfig,
    RAZORPAY_PREMIUM_PASS_DESCRIPTION: "One-time INR 199 payment for seven days.",
    RAZORPAY_PREMIUM_PASS_AMOUNT_MINOR: "19900",
    RAZORPAY_PREMIUM_PASS_CURRENCY: "INR",
    RAZORPAY_PASS_DURATION_DAYS: "7",
    RAZORPAY_PREMIUM_PASS_INTERNATIONAL_AMOUNT_MINOR: "199",
    RAZORPAY_PREMIUM_PASS_INTERNATIONAL_CURRENCY: "USD",
    RAZORPAY_PREMIUM_PASS_INTERNATIONAL_DESCRIPTION: "One-time $1.99 USD payment for seven days.",
  };

  const details = getRazorpayInternationalPremiumPassDetails(internationalOffer);
  assert.equal(details?.amountMinor, 199);
  assert.equal(details?.currency, "USD");
  assert.equal(details?.durationDays, 7);
  assert.match(details?.planDescription ?? "", /\$1\.99 USD/u);
  assert.equal(getRazorpayInternationalPremiumPassConfiguration({
    ...internationalOffer,
    RAZORPAY_PREMIUM_PASS_INTERNATIONAL_ENABLED: "true",
  }), null);

  const livePayPalConfig = {
    ...internationalOffer,
    NODE_ENV: "production",
    RAZORPAY_MODE: "live",
    RAZORPAY_LIVE_CHECKOUT_APPROVED: "true",
    RAZORPAY_KEY_ID: "rzp_live_0123456789AbCd",
    RAZORPAY_PREMIUM_PASS_INTERNATIONAL_ENABLED: "true",
  };
  const config = getRazorpayInternationalPremiumPassConfiguration(livePayPalConfig);
  assert.equal(config?.mode, "live");
  assert.equal(config?.amountMinor, 199);
  assert.equal(config?.currency, "USD");

  assert.equal(getRazorpayInternationalPremiumPassDetails({
    ...internationalOffer,
    RAZORPAY_PREMIUM_PASS_INTERNATIONAL_CURRENCY: "INR",
  }), null);
});

test("Live Mode requires production environment, explicit mode, and live credentials", () => {
  const liveConfig = {
    ...validConfig,
    NODE_ENV: "production",
    RAZORPAY_MODE: "live",
    RAZORPAY_LIVE_CHECKOUT_APPROVED: "true",
    RAZORPAY_KEY_ID: "rzp_live_0123456789AbCd",
  };
  assert.equal(getRazorpayCredentials(liveConfig)?.mode, "live");
  assert.equal(getRazorpayPlanConfiguration(liveConfig)?.mode, "live");
  assert.equal(getRazorpayCredentials({
    ...liveConfig,
    RAZORPAY_LIVE_CHECKOUT_APPROVED: "false",
  }), null);
  assert.equal(getRazorpayCredentials({
    ...liveConfig,
    RAZORPAY_MODE: "test",
  }), null);
  assert.equal(getRazorpayCredentials({
    ...liveConfig,
    RAZORPAY_MODE: "live",
    RAZORPAY_KEY_ID: "rzp_test_0123456789AbCd",
  }), null);
  assert.equal(getRazorpayCredentials({
    ...liveConfig,
    RAZORPAY_MODE: "invalid",
  }), null);
});

test("Checkout signature accepts only the expected payment and subscription pair", () => {
  const paymentId = "pay_test123";
  const subscriptionId = "sub_test123";
  const secret = "key-secret-for-test";
  const signature = createHmac("sha256", secret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest("hex");

  assert.equal(isValidCheckoutSignature(paymentId, subscriptionId, signature, secret), true);
  assert.equal(isValidCheckoutSignature(paymentId, "sub_other", signature, secret), false);
  assert.equal(isValidCheckoutSignature(paymentId, subscriptionId, "not-a-signature", secret), false);
});

test("one-time Checkout signature binds the Razorpay order and payment", () => {
  const secret = "server-secret";
  const orderId = "order_abcdefghijklmn";
  const paymentId = "pay_abcdefghijklmn";
  const signature = createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  assert.equal(isValidOrderCheckoutSignature(orderId, paymentId, signature, secret), true);
  assert.equal(isValidOrderCheckoutSignature("order_other", paymentId, signature, secret), false);
});

test("webhook signature is checked against the original raw bytes", () => {
  const raw = Buffer.from('{"event":"subscription.activated"}');
  const secret = "webhook-secret-for-test";
  const signature = createHmac("sha256", secret).update(raw).digest("hex");

  assert.equal(isValidWebhookSignature(raw, signature, secret), true);
  assert.equal(isValidWebhookSignature(Buffer.from('{"event":"subscription.paused"}'), signature, secret), false);
});

test("webhook retry keys are stable and event IDs are normalized", () => {
  const body = Buffer.from('{"event":"subscription.charged"}');
  assert.equal(webhookDedupeKey("evt_retry_1", body), "evt_retry_1");
  assert.equal(webhookDedupeKey("invalid.event.id", body), webhookDedupeKey(undefined, body));
  assert.equal(webhookDedupeKey(undefined, body), webhookDedupeKey(undefined, body));
});

test("only an active, unexpired subscription grants premium access", () => {
  const now = new Date("2026-11-24T00:00:00.000Z");
  assert.equal(hasVerifiedPremiumAccess("active", new Date("2026-12-24T00:00:00.000Z"), true, now), true);
  assert.equal(hasVerifiedPremiumAccess("active", new Date("2026-12-24T00:00:00.000Z"), false, now), false);
  assert.equal(hasVerifiedPremiumAccess("active", null, true, now), false);
  assert.equal(hasVerifiedPremiumAccess("pending", new Date("2026-12-24T00:00:00.000Z"), true, now), false);
  assert.equal(hasVerifiedPremiumAccess("halted", new Date("2026-12-24T00:00:00.000Z"), true, now), false);
  assert.equal(hasVerifiedPremiumAccess("paused", new Date("2026-12-24T00:00:00.000Z"), true, now), false);
  assert.equal(hasVerifiedPremiumAccess("cancelled", new Date("2026-12-24T00:00:00.000Z"), true, now), false);
  assert.equal(hasVerifiedPremiumAccess("active", new Date("2026-11-23T23:59:59.000Z"), true, now), false);
});

test("only a captured, currently valid one-time pass grants premium access", () => {
  const now = new Date("2026-11-24T00:00:00.000Z");
  assert.equal(hasVerifiedPremiumPassAccess(
    "captured",
    new Date("2026-11-23T00:00:00.000Z"),
    new Date("2026-11-30T00:00:00.000Z"),
    now,
  ), true);
  assert.equal(hasVerifiedPremiumPassAccess(
    "authorized",
    new Date("2026-11-23T00:00:00.000Z"),
    new Date("2026-11-30T00:00:00.000Z"),
    now,
  ), false);
  assert.equal(hasVerifiedPremiumPassAccess(
    "captured",
    new Date("2026-11-25T00:00:00.000Z"),
    new Date("2026-12-02T00:00:00.000Z"),
    now,
  ), false);
  assert.equal(hasVerifiedPremiumPassAccess(
    "captured",
    new Date("2026-11-16T00:00:00.000Z"),
    new Date("2026-11-23T00:00:00.000Z"),
    now,
  ), false);
});

test("subscription/payment status mapping and user ownership remain strict", () => {
  assert.equal(mapSubscriptionStatus("active"), "active");
  assert.equal(mapSubscriptionStatus("unrecognized-provider-state"), "unknown");
  assert.equal(mapPaymentStatus("captured"), "captured");
  assert.equal(mapPaymentStatus("failed"), "failed");
  assert.equal(mapPaymentStatus("chargeback"), "unknown");
  assert.equal(subscriptionBelongsToUser("firebase-user-a", "firebase-user-a"), true);
  assert.equal(subscriptionBelongsToUser("firebase-user-a", "firebase-user-b"), false);
});
