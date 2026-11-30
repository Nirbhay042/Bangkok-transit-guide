import type { NextFunction, Request, Response } from "express";
import { clerkClient, getAuth } from "@clerk/express";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      authProvider?: "firebase";
      firebaseUser?: {
        uid: string;
        email: string | null;
        displayName: string | null;
        emailVerified: boolean;
      };
    }
  }
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const userId = req.firebaseUser
    ? req.userId ?? req.firebaseUser.uid
    : process.env.AUTH_PROVIDER === "firebase"
      ? null
      : getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  if (req.authProvider === "firebase" && !req.firebaseUser?.emailVerified) {
    res.status(403).json({ error: "Verify your email before using account features." });
    return;
  }
  req.userId = userId;
  next();
}

export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (req.authProvider === "firebase" && !req.firebaseUser?.emailVerified) {
    next();
    return;
  }
  const userId = req.firebaseUser
    ? req.userId ?? req.firebaseUser.uid
    : process.env.AUTH_PROVIDER === "firebase"
      ? null
      : getAuth(req).userId;
  if (userId) req.userId = userId;
  next();
}

export function requireUserId(req: Request): string {
  if (!req.userId) {
    throw new Error("Authenticated user id is missing");
  }
  return req.userId;
}

export async function hasModeratorAccess(userId: string): Promise<boolean> {
  const allowedEmails = getConfiguredEmails("MODERATOR_EMAILS");
  const primaryEmail = await getIdentityEmail(userId);
  if (!primaryEmail) return false;
  return allowedEmails.has(primaryEmail) || getConfiguredEmails("ADMIN_EMAILS").has(primaryEmail);
}

async function getIdentityEmail(userId: string): Promise<string | null> {
  if (process.env.AUTH_PROVIDER === "firebase") {
    const { getFirebaseAdminAuth } = await import("../lib/firebaseAdmin");
    const { getFirebaseUidForAppUser } = await import("../lib/firebaseIdentity");
    const firebaseUid = await getFirebaseUidForAppUser(userId) ?? userId;
    const user = await getFirebaseAdminAuth().getUser(firebaseUid);
    return user.email?.trim().toLowerCase() ?? null;
  }
  const user = await clerkClient.users.getUser(userId);
  return user.emailAddresses
    .find((address) => address.id === user.primaryEmailAddressId)
    ?.emailAddress.trim().toLowerCase() ?? null;
}

function getConfiguredEmails(key: "ADMIN_EMAILS" | "MODERATOR_EMAILS"): Set<string> {
  const providerKey = process.env.AUTH_PROVIDER === "firebase" ? `FIREBASE_${key}` : "";
  return new Set([process.env[key] ?? "", providerKey ? process.env[providerKey] ?? "" : ""]
    .join(",")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean));
}

export function getConfiguredAdminCount(): number {
  return getConfiguredEmails("ADMIN_EMAILS").size;
}

export function getConfiguredAdminEmails(): string[] {
  return [...getConfiguredEmails("ADMIN_EMAILS")];
}

export async function hasAdminAccess(userId: string): Promise<boolean> {
  const allowedEmails = getConfiguredEmails("ADMIN_EMAILS");
  if (allowedEmails.size === 0) return false;
  const primaryEmail = await getIdentityEmail(userId);
  return primaryEmail ? allowedEmails.has(primaryEmail) : false;
}

export async function requireModerator(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!(await hasModeratorAccess(requireUserId(req)))) {
      res.status(403).json({ error: "Moderator access required" });
      return;
    }
    next();
  } catch (error) {
    req.log.warn({ err: error }, "Moderator access check failed");
    res.status(503).json({ error: "Moderator access could not be checked right now." });
  }
}

export function createRequireAdmin(
  accessCheck: (userId: string) => Promise<boolean> = hasAdminAccess,
): (req: Request, res: Response, next: NextFunction) => Promise<void> {
  return async (req, res, next): Promise<void> => {
    try {
      if (!(await accessCheck(requireUserId(req)))) {
        res.status(403).json({ error: "Admin access required" });
        return;
      }
      next();
    } catch (error) {
      req.log.error({ err: error }, "Admin access check failed");
      res.status(503).json({ error: "Admin access could not be checked right now." });
    }
  };
}

export const requireAdmin = createRequireAdmin();
