import assert from "node:assert/strict";
import test from "node:test";
import {
  isResendConfigured,
  ResendDeliveryError,
  sendResendEmail,
} from "../src/lib/resend.ts";

test("Resend email delivery uses the project API key and sender payload", async () => {
  const previous = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "test-only-key";
  let request;
  try {
    const result = await sendResendEmail({
      from: "Bangkok Transit Guide <no-reply@example.com>",
      to: "traveler@example.com",
      subject: "Verification code",
      text: "123456",
    }, "auth-verification-1", async (url, init) => {
      request = { url, init };
      return new Response(JSON.stringify({ id: "email_test" }), { status: 200 });
    });

    assert.equal(request.url, "https://api.resend.com/emails");
    assert.equal(request.init.headers.Authorization, "Bearer test-only-key");
    assert.equal(request.init.headers["Idempotency-Key"], "auth-verification-1");
    assert.deepEqual(JSON.parse(request.init.body), {
      from: "Bangkok Transit Guide <no-reply@example.com>",
      to: "traveler@example.com",
      subject: "Verification code",
      text: "123456",
    });
    assert.deepEqual(result, { id: "email_test" });
  } finally {
    if (previous === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous;
  }
});

test("Resend provider errors keep status and safe code without logging message content", async () => {
  const previous = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "test-only-key";
  try {
    await assert.rejects(
      sendResendEmail({
        from: "Bangkok Transit Guide <no-reply@example.com>",
        to: "traveler@example.com",
        subject: "Verification code",
        text: "123456",
      }, undefined, async () => new Response(JSON.stringify({
        name: "validation_error",
        message: "Sensitive detail should not be copied to logs",
      }), { status: 422 })),
      (error) => {
        assert.ok(error instanceof ResendDeliveryError);
        assert.equal(error.status, 422);
        assert.equal(error.providerCode, "validation_error");
        assert.doesNotMatch(error.message, /Sensitive detail/);
        return true;
      },
    );
  } finally {
    if (previous === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous;
  }
});

test("Resend configuration requires a non-empty project key", () => {
  const previous = process.env.RESEND_API_KEY;
  try {
    delete process.env.RESEND_API_KEY;
    assert.equal(isResendConfigured(), false);
    process.env.RESEND_API_KEY = " ";
    assert.equal(isResendConfigured(), false);
    process.env.RESEND_API_KEY = "test-only-key";
    assert.equal(isResendConfigured(), true);
  } finally {
    if (previous === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous;
  }
});
