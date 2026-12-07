import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  ExportAdminAuditQueryParams,
  GetAdminBrowserPerformanceQueryParams,
  RevokeAdminUserSessionBody,
  RevokeAdminUserSessionParams,
  UpdateAdminFeedbackTriageBody,
} from "../../../lib/api-zod/src/generated/api.ts";
import { sessionRevocationBlock } from "../src/lib/adminSessionPolicy.ts";
import { normalizeBrowserReportDays } from "../src/lib/browserTelemetryPolicy.ts";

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

test("browser performance telemetry is retired from both implementation and API contract", async () => {
  const route = await readFile(new URL("../src/routes/browserTelemetry.ts", import.meta.url), "utf8");
  const contract = await readFile(new URL("../../../lib/api-spec/openapi.yaml", import.meta.url), "utf8");
  assert.match(route, /res\.status\(410\)/);
  assert.match(contract, /deprecated: true\s+summary: Browser performance sample collection has been retired\s+responses:\s+"410"/);
  assert.doesNotMatch(contract, /BrowserTelemetryInput:/);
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
