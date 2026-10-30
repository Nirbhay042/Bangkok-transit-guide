import { and, eq, isNull } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  authChallengesTable,
  authUsersTable,
  db,
} from "@workspace/db";
import {
  AUTH_SESSION_COOKIE,
  AUTH_SESSION_TTL_MS,
  createAuthSession,
  getSessionUser,
  hashPassword,
  isPasswordLengthAllowed,
  issueEmailChallenge,
  normalizeEmail,
  revokeUserSessions,
  takeRateLimit,
  verifyPassword,
  consumeEmailChallenge,
  deleteAuthSession,
} from "../lib/authSecurity";
import { sendAuthCodeEmail } from "../lib/authEmail";

const router: IRouter = Router();
const genericResetMessage = "If an account matches that email, a reset code will be sent.";
const genericVerifyMessage = "If verification is needed, a new code will be sent.";

router.use((req, res, next) => {
  if (req.method !== "POST") {
    next();
    return;
  }
  const origin = req.get("origin");
  if (!origin) {
    next();
    return;
  }
  const forwardedHost = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  const requestHost = (forwardedHost || req.get("host") || "").toLowerCase();
  try {
    if (new URL(origin).host.toLowerCase() !== requestHost) {
      res.status(403).json({ error: "Request origin is not allowed." });
      return;
    }
  } catch {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
});

function getSessionToken(req: Request): string | undefined {
  const token = req.cookies?.[AUTH_SESSION_COOKIE];
  return typeof token === "string" ? token : undefined;
}

function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
): void {
  res.cookie(AUTH_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: req.secure,
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_SESSION_TTL_MS,
  });
}

function clearSessionCookie(
  req: Request,
  res: Response,
): void {
  res.clearCookie(AUTH_SESSION_COOKIE, {
    httpOnly: true,
    secure: req.secure,
    sameSite: "lax",
    path: "/",
  });
}

async function enforceLimit(
  req: Request,
  res: Response,
  scope: string,
  email: string | null,
  options: { ipMax: number; emailMax: number; windowMs: number },
): Promise<boolean> {
  const ipLimit = await takeRateLimit(
    `${scope}:ip`,
    req.ip || "unknown",
    options.ipMax,
    options.windowMs,
  );
  const emailLimit = email
    ? await takeRateLimit(`${scope}:email`, email, options.emailMax, options.windowMs)
    : { allowed: true, retryAfterSeconds: 1 };
  const limited = [ipLimit, emailLimit].find((result) => !result.allowed);
  if (!limited) return true;
  res.setHeader("Retry-After", String(limited.retryAfterSeconds));
  res.status(429).json({ error: "Too many attempts. Please wait and try again." });
  return false;
}

function validCode(value: unknown): value is string {
  return typeof value === "string" && /^\d{6}$/.test(value);
}

async function sendCode(
  req: Request,
  email: string,
  purpose: "verify_email" | "reset_password",
  userId: string,
): Promise<boolean> {
  try {
    const code = await issueEmailChallenge(userId, email, purpose);
    await sendAuthCodeEmail(email, code, purpose);
    return true;
  } catch {
    req.log.error({ emailDelivery: true, purpose }, "Authentication email could not be sent");
    return false;
  }
}

router.get("/auth/me", async (req, res): Promise<void> => {
  try {
    const user = await getSessionUser(getSessionToken(req));
    if (!user) {
      res.json({ user: null });
      return;
    }
    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        imageUrl: null,
      },
    });
  } catch {
    res.status(503).json({ error: "Authentication is temporarily unavailable." });
  }
});

router.post("/auth/signup", async (req, res): Promise<void> => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (!email) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  if (typeof password !== "string" || password.length === 0) {
    res.status(400).json({ error: "Enter a password." });
    return;
  }
  if (Array.from(password).length < 8) {
    res.status(400).json({ error: "Use at least 8 characters." });
    return;
  }
  if (!isPasswordLengthAllowed(password)) {
    res.status(400).json({ error: "This password does not meet the requirements." });
    return;
  }
  if (!(await enforceLimit(req, res, "signup", email, {
    ipMax: 6,
    emailMax: 3,
    windowMs: 15 * 60 * 1000,
  }))) return;

  const [existing] = await db.select({ id: authUsersTable.id })
    .from(authUsersTable)
    .where(eq(authUsersTable.email, email))
    .limit(1);
  if (existing) {
    res.status(409).json({ error: "An account may already exist. Try signing in or resetting the password." });
    return;
  }

  try {
    const localPart = email.split("@")[0] || "Bangkok traveler";
    const [user] = await db.insert(authUsersTable).values({
      email,
      passwordHash: await hashPassword(password),
      displayName: localPart.slice(0, 64),
    }).returning();
    if (!user) {
      res.status(500).json({ error: "Unable to create the account." });
      return;
    }
    if (!(await sendCode(req, email, "verify_email", user.id))) {
      res.status(503).json({
        error: "We could not send a verification code right now. Try again shortly.",
        verificationRequired: true,
        email,
      });
      return;
    }
    res.status(202).json({ verificationRequired: true, email });
  } catch {
    res.status(409).json({ error: "An account may already exist. Try signing in or resetting the password." });
  }
});

router.post("/auth/verify-email", async (req, res): Promise<void> => {
  const email = normalizeEmail(req.body?.email);
  const code = req.body?.code;
  if (!email || !validCode(code)) {
    res.status(400).json({ error: "Enter the email address and six-digit code." });
    return;
  }
  if (!(await enforceLimit(req, res, "verify-email", email, {
    ipMax: 12,
    emailMax: 6,
    windowMs: 15 * 60 * 1000,
  }))) return;

  const challenge = await consumeEmailChallenge(email, "verify_email", code);
  if (!challenge) {
    res.status(400).json({ error: "That code is invalid or expired. Request a new code and try again." });
    return;
  }
  const [user] = await db.update(authUsersTable)
    .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(authUsersTable.id, challenge.userId), eq(authUsersTable.email, email)))
    .returning();
  if (!user) {
    res.status(400).json({ error: "That code is invalid or expired. Request a new code and try again." });
    return;
  }
  const sessionToken = await createAuthSession(user.id);
  setSessionCookie(req, res, sessionToken);
  res.json({ user: { id: user.id, email: user.email, displayName: user.displayName, imageUrl: null } });
});

router.post("/auth/resend-verification", async (req, res): Promise<void> => {
  const email = normalizeEmail(req.body?.email);
  if (!email) {
    res.status(202).json({ message: genericVerifyMessage });
    return;
  }
  if (!(await enforceLimit(req, res, "resend-verification", email, {
    ipMax: 8,
    emailMax: 3,
    windowMs: 15 * 60 * 1000,
  }))) return;

  const [user] = await db.select()
    .from(authUsersTable)
    .where(and(eq(authUsersTable.email, email), isNull(authUsersTable.emailVerifiedAt)))
    .limit(1);
  if (user && !(await sendCode(req, email, "verify_email", user.id))) {
    res.status(503).json({ error: "We could not send a new code right now. Try again shortly." });
    return;
  }
  res.status(202).json({ message: genericVerifyMessage });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (!email || typeof password !== "string" || !isPasswordLengthAllowed(password)) {
    res.status(400).json({ error: "Email or password is incorrect." });
    return;
  }
  if (!(await enforceLimit(req, res, "login", email, {
    ipMax: 12,
    emailMax: 8,
    windowMs: 15 * 60 * 1000,
  }))) return;

  const [user] = await db.select().from(authUsersTable)
    .where(eq(authUsersTable.email, email))
    .limit(1);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    res.status(401).json({ error: "Email or password is incorrect." });
    return;
  }
  if (!user.emailVerifiedAt) {
    if (!(await sendCode(req, email, "verify_email", user.id))) {
      res.status(503).json({
        error: "Your email still needs verification. We could not send a new code right now.",
        verificationRequired: true,
        email,
      });
      return;
    }
    res.status(202).json({ verificationRequired: true, email });
    return;
  }

  const sessionToken = await createAuthSession(user.id);
  setSessionCookie(req, res, sessionToken);
  res.json({ user: { id: user.id, email: user.email, displayName: user.displayName, imageUrl: null } });
});

router.post("/auth/password/forgot", async (req, res): Promise<void> => {
  const email = normalizeEmail(req.body?.email);
  if (!(await enforceLimit(req, res, "password-reset-request", email, {
    ipMax: 10,
    emailMax: 3,
    windowMs: 60 * 60 * 1000,
  }))) return;
  if (!email) {
    res.status(202).json({ message: genericResetMessage });
    return;
  }
  const [user] = await db.select()
    .from(authUsersTable)
    .where(eq(authUsersTable.email, email))
    .limit(1);
  if (user && !(await sendCode(req, email, "reset_password", user.id))) {
    req.log.error({ emailDelivery: true, purpose: "reset_password" }, "Password reset email delivery failed");
  }
  res.status(202).json({ message: genericResetMessage });
});

router.post("/auth/password/reset", async (req, res): Promise<void> => {
  const email = normalizeEmail(req.body?.email);
  const code = req.body?.code;
  const password = req.body?.password;
  if (!email || !validCode(code) || typeof password !== "string") {
    res.status(400).json({ error: "Enter your email, six-digit code and new password." });
    return;
  }
  if (Array.from(password).length < 8) {
    res.status(400).json({ error: "Use at least 8 characters." });
    return;
  }
  if (!isPasswordLengthAllowed(password)) {
    res.status(400).json({ error: "This password does not meet the requirements." });
    return;
  }
  if (!(await enforceLimit(req, res, "password-reset", email, {
    ipMax: 12,
    emailMax: 8,
    windowMs: 15 * 60 * 1000,
  }))) return;

  const challenge = await consumeEmailChallenge(email, "reset_password", code);
  if (!challenge) {
    res.status(400).json({ error: "That code is invalid or expired. Request a new code and try again." });
    return;
  }
  const [user] = await db.update(authUsersTable)
    .set({ passwordHash: await hashPassword(password), updatedAt: new Date() })
    .where(and(
      eq(authUsersTable.id, challenge.userId),
      eq(authUsersTable.email, email),
    ))
    .returning({ id: authUsersTable.id });
  if (!user) {
    res.status(400).json({ error: "That code is invalid or expired. Request a new code and try again." });
    return;
  }
  await revokeUserSessions(challenge.userId);
  res.json({ message: "Password updated. Sign in with your new password." });
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  await deleteAuthSession(getSessionToken(req));
  clearSessionCookie(req, res);
  res.status(204).end();
});

export default router;
