import assert from "node:assert/strict";
import test from "node:test";
import {
  ExportAdminAuditQueryParams,
  GetAdminBrowserPerformanceQueryParams,
  RevokeAdminUserSessionBody,
  RevokeAdminUserSessionParams,
  SubmitBrowserTelemetryBody,
  UpdateAdminFeedbackTriageBody,
} from "../../../lib/api-zod/src/generated/api.ts";
import { sessionRevocationBlock } from "../src/lib/adminSessionPolicy.ts";
import { normalizeBrowserReportDays, validBrowserMetricValues } from "../src/lib/browserTelemetryPolicy.ts";

test("session revocation needs explicit confirmation and valid identifiers", () => {
  assert.equal(RevokeAdminUserSessionBody.safeParse({ confirm: true }).success, true);
  for (const body of [{}, { confirm: false }, { confirm: "true" }]) {
    assert.equal(RevokeAdminUserSessionBody.safeParse(body).success, false);
  }
  assert.equal(RevokeAdminUserSessionParams.safeParse({ userId: "user_Test123", sessionId: "sess_Test123" }).success, true);
  assert.equal(RevokeAdminUserSessionParams.safeParse({ userId: "../other", sessionId: "sess_Test123" }).success, false);
});

test("session revocation protects ownership, current session and ended sessions", () => {
  const input = { requestedUserId: "user_A", ownerUserId: "user_A", sessionId: "sess_A", currentSessionId: "sess_B", status: "active" };
  assert.equal(sessionRevocationBlock(input), null);
  assert.equal(sessionRevocationBlock({ ...input, ownerUserId: "user_B" })?.status, 404);
  assert.equal(sessionRevocationBlock({ ...input, currentSessionId: "sess_A" })?.status, 409);
  for (const status of ["ended", "revoked", "expired", "abandoned"]) {
    assert.equal(sessionRevocationBlock({ ...input, status })?.status, 409);
  }
});

test("feedback triage allows fixed states, bounded internal notes and self-assignment only", () => {
  const body = { status: "in_progress", priority: "high", internalNote: "Internal follow-up", assignment: "me" };
  assert.equal(UpdateAdminFeedbackTriageBody.safeParse(body).success, true);
  assert.equal(UpdateAdminFeedbackTriageBody.safeParse({ ...body, status: "public" }).success, false);
  assert.equal(UpdateAdminFeedbackTriageBody.safeParse({ ...body, priority: "super" }).success, false);
  assert.equal(UpdateAdminFeedbackTriageBody.safeParse({ ...body, assignment: "user_other" }).success, false);
  assert.equal(UpdateAdminFeedbackTriageBody.safeParse({ ...body, internalNote: "x".repeat(2001) }).success, false);
});

test("browser telemetry is opt-in and strips identity, URLs and raw error payloads", () => {
  const body = { consent: true, pageKey: "metro", device: "mobile", metrics: [{ name: "LCP", value: 1200 }] };
  const parsed = SubmitBrowserTelemetryBody.parse({ ...body, email: "not-stored", url: "not-stored", stack: "not-stored" });
  assert.deepEqual(Object.keys(parsed).sort(), ["consent", "device", "metrics", "pageKey"]);
  assert.equal(SubmitBrowserTelemetryBody.safeParse({ ...body, consent: false }).success, false);
  for (const pageKey of ["admin", "profile", "trips", "sign-in", "/private?email=anything"]) {
    assert.equal(SubmitBrowserTelemetryBody.safeParse({ ...body, pageKey }).success, false);
  }
  assert.equal(SubmitBrowserTelemetryBody.safeParse({ ...body, metrics: [{ name: "raw_error", value: 1 }] }).success, false);
});

test("browser metrics reject duplicates, invalid values and exaggerated counters", () => {
  assert.equal(validBrowserMetricValues([{ name: "CLS", value: 0.1 }, { name: "JS_ERROR", value: 1 }]), true);
  for (const metrics of [
    [{ name: "LCP", value: 10 }, { name: "LCP", value: 20 }],
    [{ name: "CLS", value: 11 }],
    [{ name: "JS_ERROR", value: 2 }],
    [{ name: "TTFB", value: Infinity }],
    [{ name: "FCP", value: -1 }],
    [{ name: "INP", value: 600001 }],
  ]) assert.equal(validBrowserMetricValues(metrics), false);
});

test("audit export ranges are bounded to 90 days", () => {
  assert.equal(ExportAdminAuditQueryParams.parse({ days: "7" }).days, 7);
  assert.equal(ExportAdminAuditQueryParams.safeParse({ days: "91" }).success, false);
  assert.equal(ExportAdminAuditQueryParams.safeParse({ days: "0" }).success, false);
});

test("browser report accepts real URL query strings for its numeric range enum", () => {
  for (const days of ["7", "30", "90"]) {
    assert.equal(GetAdminBrowserPerformanceQueryParams.parse({ days: normalizeBrowserReportDays(days) }).days, Number(days));
  }
  for (const days of ["1", "30x", "", ["7", "30"], { days: 30 }]) {
    assert.equal(GetAdminBrowserPerformanceQueryParams.safeParse({ days: normalizeBrowserReportDays(days) }).success, false);
  }
});
