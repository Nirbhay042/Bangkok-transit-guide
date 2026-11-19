import { timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { firebaseAuthChallengesTable } from "@workspace/db/schema";
import { getFirebaseAdminAuth } from "../lib/firebaseAdmin";
import { sendAuthCodeEmail } from "../lib/authEmail";
import {
  createEmailCode,
  hashOpaqueToken,
  normalizeEmail,
  takeRateLimit,
} from "../lib/authSecurity";
import { isAllowedOrigin } from "../lib/originPolicy";

const router: IRouter = Router();
const MAX_CODE_ATTEMPTS = 5;
const VERIFY_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const genericResetMessage = "If an account matches that email, we attempted to send a reset code. Check your inbox and spam folder.";
const genericVerificationMessage = "If the account needs verification, we requested a new code. Check your inbox and spam folder.";

function codeDigest(email: string, purpose: "verify_email" | "reset_password", code: string): string {
  return hashOpaqueToken(`firebase-auth-code:${purpose}:${email}:${code}`);
}

function emailActionOrigin(req: Request): string {
  const origin = req.get("origin");
  if (origin && isAllowedOrigin(origin)) return new URL(origin).origin;
  return "https://bangkoktransitguide.com";
}

async function enforceEmailLimit(
  req: Request,
  res: Response,
  action: string,
  email: string,
  limits = { ipMax: 8, emailMax: 3 },
): Promise<boolean> {
  const ipLimit = await takeRateLimit(
    `firebase-auth:${action}:ip`,
    req.ip || "unknown",
    limits.ipMax,
    60 * 60 * 1000,
  );
  const emailLimit = await takeRateLimit(
    `firebase-auth:${action}:email`,
    email,
    limits.emailMax,
    60 * 60 * 1000,
  );
  const limited = [ipLimit, emailLimit].find((result) => !result.allowed);
  if (!limited) return true;
  res.setHeader("Retry-After", String(limited.retryAfterSeconds));
  res.status(429).json({ error: "Too many email requests. Please wait before trying again." });
  return false;
}

async function issueCode(
  uid: string,
  email: string,
  purpose: "verify_email" | "reset_password",
): Promise<string> {
  const now = new Date();
  const code = createEmailCode();
  await db.update(firebaseAuthChallengesTable)
    .set({ consumedAt: now })
    .where(and(
      eq(firebaseAuthChallengesTable.email, email),
      eq(firebaseAuthChallengesTable.purpose, purpose),
      isNull(firebaseAuthChallengesTable.consumedAt),
    ));
  await db.insert(firebaseAuthChallengesTable).values({
    firebaseUid: uid,
    email,
    purpose,
    codeHash: codeDigest(email, purpose, code),
    expiresAt: new Date(now.getTime() + (purpose === "verify_email" ? VERIFY_CODE_TTL_MS : RESET_CODE_TTL_MS)),
  });
  return code;
}

async function consumeCode(input: {
  email: string;
  purpose: "verify_email" | "reset_password";
  code: string;
  uid?: string;
}): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [challenge] = await tx.select()
      .from(firebaseAuthChallengesTable)
      .where(and(
        eq(firebaseAuthChallengesTable.email, input.email),
        eq(firebaseAuthChallengesTable.purpose, input.purpose),
        ...(input.uid ? [eq(firebaseAuthChallengesTable.firebaseUid, input.uid)] : []),
        isNull(firebaseAuthChallengesTable.consumedAt),
      ))
      .orderBy(desc(firebaseAuthChallengesTable.createdAt))
      .limit(1)
      .for("update");
    if (!challenge || challenge.expiresAt.getTime() <= Date.now()) return null;

    const supplied = Buffer.from(codeDigest(input.email, input.purpose, input.code), "hex");
    const stored = Buffer.from(challenge.codeHash, "hex");
    const matches = supplied.length === stored.length && timingSafeEqual(supplied, stored);
    if (!matches) {
      const attemptCount = challenge.attemptCount + 1;
      await tx.update(firebaseAuthChallengesTable)
        .set({
          attemptCount,
          ...(attemptCount >= MAX_CODE_ATTEMPTS ? { consumedAt: new Date() } : {}),
        })
        .where(eq(firebaseAuthChallengesTable.id, challenge.id));
      return null;
    }

    await tx.update(firebaseAuthChallengesTable)
      .set({ consumedAt: new Date() })
      .where(eq(firebaseAuthChallengesTable.id, challenge.id));
    return challenge.firebaseUid;
  });
}

async function verifyCodeWithoutConsuming(input: {
  email: string;
  purpose: "reset_password";
  code: string;
}): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [challenge] = await tx.select()
      .from(firebaseAuthChallengesTable)
      .where(and(
        eq(firebaseAuthChallengesTable.email, input.email),
        eq(firebaseAuthChallengesTable.purpose, input.purpose),
        isNull(firebaseAuthChallengesTable.consumedAt),
      ))
      .orderBy(desc(firebaseAuthChallengesTable.createdAt))
      .limit(1)
      .for("update");
    if (!challenge || challenge.expiresAt.getTime() <= Date.now()) return null;

    const supplied = Buffer.from(codeDigest(input.email, input.purpose, input.code), "hex");
    const stored = Buffer.from(challenge.codeHash, "hex");
    const matches = supplied.length === stored.length && timingSafeEqual(supplied, stored);
    if (!matches) {
      const attemptCount = challenge.attemptCount + 1;
      await tx.update(firebaseAuthChallengesTable)
        .set({
          attemptCount,
          ...(attemptCount >= MAX_CODE_ATTEMPTS ? { consumedAt: new Date() } : {}),
        })
        .where(eq(firebaseAuthChallengesTable.id, challenge.id));
      return null;
    }

    return challenge.firebaseUid;
  });
}

router.post("/auth/email/verification", async (req, res): Promise<void> => {
  if (process.env.AUTH_PROVIDER !== "firebase") {
    res.status(404).json({ error: "This authentication route is not enabled." });
    return;
  }
  const user = req.firebaseUser;
  if (!user?.uid || !user.email) {
    res.status(401).json({ error: "Sign in to request an email verification code." });
    return;
  }

  try {
    if (!(await enforceEmailLimit(req, res, "verification-send", user.email))) return;
    const account = await getFirebaseAdminAuth().getUser(user.uid);
    if (account.emailVerified) {
      res.json({ sent: true });
      return;
    }
    const code = await issueCode(user.uid, user.email, "verify_email");
    await sendAuthCodeEmail(user.email, code, "verify_email");
    res.json({ sent: true });
  } catch (error) {
    req.log.error({ err: error }, "Firebase verification email could not be sent");
    res.status(503).json({ error: "Verification email could not be sent. Check email setup and try again." });
  }
});

router.post("/auth/email/verification/resend", async (req, res): Promise<void> => {
  if (process.env.AUTH_PROVIDER !== "firebase") {
    res.status(404).json({ error: "This authentication route is not enabled." });
    return;
  }
  const email = normalizeEmail(req.body?.email);
  if (!email) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }

  try {
    if (!(await enforceEmailLimit(req, res, "verification-resend-public", email))) return;
    const account = await getFirebaseAdminAuth().getUserByEmail(email);
    if (!account.emailVerified && account.email) {
      const code = await issueCode(account.uid, email, "verify_email");
      await sendAuthCodeEmail(email, code, "verify_email");
    }
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
    if (code !== "auth/user-not-found") {
      req.log.error({ err: error }, "Firebase verification email could not be resent");
    }
  }
  res.json({ message: genericVerificationMessage });
});

router.post("/auth/email/verification/confirm", async (req, res): Promise<void> => {
  if (process.env.AUTH_PROVIDER !== "firebase") {
    res.status(404).json({ error: "This authentication route is not enabled." });
    return;
  }
  const user = req.firebaseUser;
  const email = normalizeEmail(user?.email) ?? normalizeEmail(req.body?.email);
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!email) {
    res.status(400).json({ error: "Enter the email address used to create your account." });
    return;
  }
  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: "Enter the 6-digit code from your email." });
    return;
  }

  try {
    if (!(await enforceEmailLimit(req, res, "verification-confirm", email, { ipMax: 20, emailMax: 10 }))) return;
    const uid = await consumeCode({
      email,
      purpose: "verify_email",
      code,
      ...(user?.uid ? { uid: user.uid } : {}),
    });
    if (!uid) {
      res.status(400).json({ error: "That code is invalid or expired. Request a new one and try again." });
      return;
    }
    const account = await getFirebaseAdminAuth().getUser(uid);
    if (account.email?.toLowerCase() !== email) {
      res.status(400).json({ error: "That verification request is no longer valid. Request a new code." });
      return;
    }
    await getFirebaseAdminAuth().updateUser(uid, { emailVerified: true });
    await getFirebaseAdminAuth().revokeRefreshTokens(uid);
    res.json({ verified: true });
  } catch (error) {
    req.log.error({ err: error }, "Firebase email verification could not be completed");
    res.status(503).json({ error: "Email verification could not be completed. Please try again." });
  }
});

router.post("/auth/password-reset", async (req, res): Promise<void> => {
  if (process.env.AUTH_PROVIDER !== "firebase") {
    res.status(404).json({ error: "This authentication route is not enabled." });
    return;
  }
  const email = normalizeEmail(req.body?.email);
  if (!email) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  try {
    if (!(await enforceEmailLimit(req, res, "password-reset-send", email))) return;
    const user = await getFirebaseAdminAuth().getUserByEmail(email);
    const code = await issueCode(user.uid, email, "reset_password");
    await sendAuthCodeEmail(email, code, "reset_password");
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
    if (code !== "auth/user-not-found") {
      req.log.error({ err: error }, "Firebase password-reset email could not be sent");
    }
  }
  res.json({ message: genericResetMessage });
});

router.post("/auth/password-reset/verify", async (req, res): Promise<void> => {
  if (process.env.AUTH_PROVIDER !== "firebase") {
    res.status(404).json({ error: "This authentication route is not enabled." });
    return;
  }
  const email = normalizeEmail(req.body?.email);
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!email || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: "Enter your email and the 6-digit reset code." });
    return;
  }

  try {
    if (!(await enforceEmailLimit(req, res, "password-reset-verify", email, { ipMax: 20, emailMax: 10 }))) return;
    const uid = await verifyCodeWithoutConsuming({ email, purpose: "reset_password", code });
    if (!uid) {
      res.status(400).json({ error: "That code is invalid or expired. Request a new one and try again." });
      return;
    }
    const user = await getFirebaseAdminAuth().getUser(uid);
    if (user.email?.toLowerCase() !== email) {
      res.status(400).json({ error: "That reset request is no longer valid. Request a new code." });
      return;
    }
    res.json({ verified: true });
  } catch (error) {
    req.log.error({ err: error }, "Firebase password-reset code could not be verified");
    res.status(503).json({ error: "The reset code could not be verified. Please try again." });
  }
});

router.post("/auth/password-reset/confirm", async (req, res): Promise<void> => {
  if (process.env.AUTH_PROVIDER !== "firebase") {
    res.status(404).json({ error: "This authentication route is not enabled." });
    return;
  }
  const email = normalizeEmail(req.body?.email);
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  const password = req.body?.password;
  if (!email || !/^\d{6}$/.test(code) || typeof password !== "string") {
    res.status(400).json({ error: "Enter a valid email, 6-digit code, and new password." });
    return;
  }
  if (Array.from(password).length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters." });
    return;
  }

  try {
    if (!(await enforceEmailLimit(req, res, "password-reset-confirm", email, { ipMax: 20, emailMax: 10 }))) return;
    const uid = await consumeCode({ email, purpose: "reset_password", code });
    if (!uid) {
      res.status(400).json({ error: "That code is invalid or expired. Request a new one and try again." });
      return;
    }
    const user = await getFirebaseAdminAuth().getUser(uid);
    if (user.email?.toLowerCase() !== email) {
      res.status(400).json({ error: "That reset request is no longer valid. Request a new code." });
      return;
    }
    // A valid, single-use reset code proves control of this email address.
    await getFirebaseAdminAuth().updateUser(uid, { password, emailVerified: true });
    await getFirebaseAdminAuth().revokeRefreshTokens(uid);
    res.json({ reset: true });
  } catch (error) {
    req.log.error({ err: error }, "Firebase password reset could not be completed");
    res.status(503).json({ error: "The password could not be reset. Please request a new code." });
  }
});

export default router;
