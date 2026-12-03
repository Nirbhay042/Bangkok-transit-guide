import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import {
  canResumeSafely,
  createStorageAlertDedupeKey,
  getCrossedThresholds,
  getStorageAlertMessage,
  getUploadProtectionDecision,
  getUsagePhase,
  validateStorageThresholds,
} from "../src/lib/r2StoragePolicy.ts";
import { R2UploadSizeError, streamRequestToR2 } from "../src/lib/r2UploadStream.ts";

const thresholds = {
  warningPercent: 80,
  criticalPercent: 90,
  blockPercent: 95,
  fullPercent: 100,
};

const freshSample = new Date("2026-12-03T12:00:00.000Z");

function protection(overrides = {}) {
  return getUploadProtectionDecision({
    monitorStatus: "healthy",
    sampledAt: freshSample,
    now: new Date("2026-12-03T12:05:00.000Z"),
    monitorFrequencyMinutes: 15,
    automaticProtectionEnabled: true,
    manualUploadsPaused: false,
    paidUsageApproved: false,
    currentBytes: 5_000_000_000,
    allowanceGbMonth: 10,
    thresholds,
    ...overrides,
  });
}

test("storage phases remain normal at 50% and cross the exact 80/90/95/100 defaults", () => {
  assert.equal(getUsagePhase(50, thresholds), 0);
  assert.equal(getUsagePhase(80, thresholds), 1);
  assert.equal(getUsagePhase(90, thresholds), 2);
  assert.equal(getUsagePhase(95, thresholds), 3);
  assert.equal(getUsagePhase(100, thresholds), 4);
});

test("threshold configuration must be strictly increasing", () => {
  assert.equal(validateStorageThresholds(thresholds), true);
  assert.equal(validateStorageThresholds({ ...thresholds, criticalPercent: 80 }), false);
  assert.equal(validateStorageThresholds({ ...thresholds, fullPercent: 101 }), false);
});

test("alerts fire only for newly crossed phases and can fire again after usage falls below", () => {
  assert.deepEqual(getCrossedThresholds(0, 4, thresholds), [80, 90, 95, 100]);
  assert.deepEqual(getCrossedThresholds(4, 4, thresholds), []);
  assert.deepEqual(getCrossedThresholds(2, 3, thresholds), [95]);
  assert.deepEqual(getCrossedThresholds(0, 1, thresholds), [80]);
});

test("storage alert emails have exact 80%, 90%, 95%, and 100% messages", () => {
  assert.equal(getStorageAlertMessage("storage", 80, 95).headline, "Storage usage has reached 80%. Please review your storage.");
  assert.equal(getStorageAlertMessage("storage", 90, 95).headline, "Storage usage has reached 90%. Only 10% free allowance remains.");
  assert.match(getStorageAlertMessage("storage", 95, 95).headline, /automatically paused/);
  assert.match(getStorageAlertMessage("storage", 100, 95).headline, /allowance has been exhausted/);
  assert.match(getStorageAlertMessage("class_a", 80, 95).headline, /Class A operation usage/);
});

test("alert dedupe keys are stable for the same sample and distinct for a new sample", () => {
  const key = createStorageAlertDedupeKey(45, "storage", 90);
  assert.equal(key, createStorageAlertDedupeKey(45, "storage", 90));
  assert.notEqual(key, createStorageAlertDedupeKey(46, "storage", 90));
  assert.notEqual(key, createStorageAlertDedupeKey(45, "storage", 95));
});

test("upload streaming enforces the reserved byte count even without a client length header", async () => {
  const put = async (body, expectedSize, declaredLength) => {
    const request = Readable.from([Buffer.from(body)]);
    request.get = (name) => name === "content-length" ? declaredLength : undefined;
    const received = [];
    const storage = {
      async uploadObjectEntity(_path, stream) {
        for await (const chunk of stream) received.push(Buffer.from(chunk));
      },
    };
    await streamRequestToR2(request, storage, "/objects/uploads/example", "image/webp", expectedSize);
    return Buffer.concat(received).toString();
  };
  assert.equal(await put("image", 5, undefined), "image");
  await assert.rejects(put("images", 5, undefined), R2UploadSizeError);
  await assert.rejects(put("img", 5, undefined), R2UploadSizeError);
  await assert.rejects(put("image", 5, "6"), R2UploadSizeError);
});

test("uploads remain allowed at 50% and pause at the configured 95% threshold", () => {
  assert.equal(protection({ currentBytes: 5_000_000_000 }).uploadsBlocked, false);
  const result = protection({ currentBytes: 9_500_000_000 });
  assert.equal(result.uploadsBlocked, true);
  assert.equal(result.mode, "automatic");
});

test("manual pause and missing or stale metrics fail closed", () => {
  assert.equal(protection({ manualUploadsPaused: true }).mode, "manual_pause");
  assert.equal(protection({ monitorStatus: "failed" }).mode, "monitoring_unavailable");
  assert.equal(protection({ monitorStatus: "unconfigured" }).uploadsBlocked, true);
  assert.equal(protection({ sampledAt: new Date("2026-12-03T10:00:00.000Z") }).uploadsBlocked, true);
});

test("paid approval bypasses the size threshold only with a fresh successful reading", () => {
  assert.equal(protection({ currentBytes: 10_000_000_000, paidUsageApproved: true }).uploadsBlocked, false);
  assert.equal(protection({ currentBytes: 10_000_000_000, paidUsageApproved: true, monitorStatus: "failed" }).uploadsBlocked, true);
});

test("safe resume requires fresh metrics and usage below the configured allowance", () => {
  assert.deepEqual(canResumeSafely({
    monitorStatus: "healthy",
    sampledAt: freshSample,
    now: new Date("2026-12-03T12:05:00.000Z"),
    monitorFrequencyMinutes: 15,
    currentBytes: 9_000_000_000,
    projectedGbMonthEstimate: 9,
    allowanceGbMonth: 10,
    automaticProtectionEnabled: true,
    blockPercent: 95,
  }), { allowed: true, reason: null });
  assert.equal(canResumeSafely({
    monitorStatus: "healthy",
    sampledAt: freshSample,
    now: new Date("2026-12-03T12:05:00.000Z"),
    monitorFrequencyMinutes: 15,
    currentBytes: 10_000_000_000,
    projectedGbMonthEstimate: 9,
    allowanceGbMonth: 10,
    automaticProtectionEnabled: true,
    blockPercent: 95,
  }).allowed, false);
  assert.equal(canResumeSafely({
    monitorStatus: "stale",
    sampledAt: freshSample,
    now: new Date("2026-12-03T12:05:00.000Z"),
    monitorFrequencyMinutes: 15,
    currentBytes: 1_000_000,
    projectedGbMonthEstimate: 1,
    allowanceGbMonth: 10,
    automaticProtectionEnabled: true,
    blockPercent: 95,
  }).allowed, false);
  assert.equal(canResumeSafely({
    monitorStatus: "healthy",
    sampledAt: freshSample,
    now: new Date("2026-12-03T12:05:00.000Z"),
    monitorFrequencyMinutes: 15,
    currentBytes: 9_000_000_000,
    projectedGbMonthEstimate: 10,
    allowanceGbMonth: 10,
    automaticProtectionEnabled: true,
    blockPercent: 95,
  }).allowed, false);
  assert.equal(canResumeSafely({
    monitorStatus: "healthy",
    sampledAt: freshSample,
    now: new Date("2026-12-03T12:05:00.000Z"),
    monitorFrequencyMinutes: 15,
    currentBytes: 9_500_000_000,
    projectedGbMonthEstimate: 9,
    allowanceGbMonth: 10,
    automaticProtectionEnabled: true,
    blockPercent: 95,
  }).allowed, false);
});
