import assert from "node:assert/strict";
import test from "node:test";
import {
  getAdminReportEmailConfig,
  makeAdminReportEmail,
} from "../src/lib/adminReportEmail.ts";
import { createRequireAdmin } from "../src/middlewares/auth.ts";

test("scheduled report delivery is only configured in production with a valid sender and admin allowlist", () => {
  assert.equal(getAdminReportEmailConfig({
    NODE_ENV: "development",
    AUTH_EMAIL_FROM: "reports@example.com",
    ADMIN_EMAILS: "admin@example.com",
  }), null);
  assert.equal(getAdminReportEmailConfig({
    NODE_ENV: "production",
    AUTH_EMAIL_FROM: "not-an-email",
    ADMIN_EMAILS: "admin@example.com",
  }), null);
  assert.deepEqual(getAdminReportEmailConfig({
    NODE_ENV: "production",
    APP_ENV: "production",
    RESEND_API_KEY: "test-resend-key",
    AUTH_EMAIL_FROM: "Bangkok Guide <reports@example.com>",
    ADMIN_EMAILS: "Admin@Example.com, admin@example.com, owner@example.org",
  }), {
    from: "Bangkok Guide <reports@example.com>",
    to: ["admin@example.com", "owner@example.org"],
  });
  assert.deepEqual(getAdminReportEmailConfig({
    NODE_ENV: "production",
    APP_ENV: "production",
    RESEND_API_KEY: "test-resend-key",
    AUTH_EMAIL_FROM: "Bangkok Guide <reports@example.com>",
    ADMIN_EMAILS: "owner@example.org",
    FIREBASE_ADMIN_EMAILS: "Admin@Example.com, admin@example.com",
  }), {
    from: "Bangkok Guide <reports@example.com>",
    to: ["owner@example.org", "admin@example.com"],
  });
  assert.equal(getAdminReportEmailConfig({
    NODE_ENV: "production",
    APP_ENV: "staging",
    AUTH_EMAIL_FROM: "reports@example.com",
    ADMIN_EMAILS: "admin@example.com",
  }), null);
});

test("scheduled report email markup escapes aggregate text", () => {
  const message = makeAdminReportEmail("weekly", "<script>alert(1)</script> report");
  assert.match(message.subject, /Weekly admin report/);
  assert.match(message.text, /<script>alert\(1\)<\/script>/);
  assert.doesNotMatch(message.html, /<script>/);
  assert.match(message.html, /&lt;script&gt;/);
  assert.match(message.text, /not unique visitor counts/);
  assert.match(message.html, /groups under five events are omitted/);
});

function createResponseRecorder() {
  return {
    statusCode: undefined,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("admin middleware allows an authorized identity and rejects a non-admin identity", async () => {
  const requireAdmin = createRequireAdmin(async (userId) => userId === "authorized-admin");
  const request = (userId) => ({
    userId,
    log: { error() {} },
  });

  let nextCalled = false;
  const allowedResponse = createResponseRecorder();
  await requireAdmin(request("authorized-admin"), allowedResponse, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(allowedResponse.statusCode, undefined);

  const deniedResponse = createResponseRecorder();
  await requireAdmin(request("ordinary-user"), deniedResponse, () => {
    assert.fail("non-admin must not reach the protected route");
  });
  assert.equal(deniedResponse.statusCode, 403);
  assert.deepEqual(deniedResponse.body, { error: "Admin access required" });
});

test("admin middleware fails closed when the identity provider cannot confirm access", async () => {
  const requireAdmin = createRequireAdmin(async () => {
    throw new Error("identity provider unavailable");
  });
  const response = createResponseRecorder();
  await requireAdmin({
    userId: "candidate-admin",
    log: { error() {} },
  }, response, () => {
    assert.fail("unknown access must not reach the protected route");
  });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, { error: "Admin access could not be checked right now." });
});
