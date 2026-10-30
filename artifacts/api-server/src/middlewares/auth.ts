import { and, eq, gt } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { authSessionsTable, authUsersTable, db } from "@workspace/db";
import { AUTH_SESSION_COOKIE, getSessionUser, hashOpaqueToken } from "../lib/authSecurity";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  void (async () => {
    const sessionToken = req.cookies?.[AUTH_SESSION_COOKIE];
    if (typeof sessionToken !== "string" || sessionToken.length > 200) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const [session] = await db
        .select({ userId: authUsersTable.id })
        .from(authSessionsTable)
        .innerJoin(authUsersTable, eq(authSessionsTable.userId, authUsersTable.id))
        .where(and(
          eq(authSessionsTable.tokenHash, hashOpaqueToken(sessionToken)),
          gt(authSessionsTable.expiresAt, new Date()),
          gt(authUsersTable.emailVerifiedAt, new Date(0)),
        ))
        .limit(1);
      if (!session) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      req.userId = session.userId;
      next();
    } catch (error) {
      req.log.error({ err: error }, "Session authentication failed");
      res.status(503).json({ error: "Authentication is temporarily unavailable." });
    }
  })();
}

export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const sessionToken = req.cookies?.[AUTH_SESSION_COOKIE];
  if (typeof sessionToken !== "string" || sessionToken.length > 200) {
    next();
    return;
  }
  void getSessionUser(sessionToken)
    .then((user) => {
      if (user) req.userId = user.id;
      next();
    })
    .catch((error) => {
      req.log.warn({ err: error }, "Optional session lookup failed");
      next();
    });
}

export function requireUserId(req: Request): string {
  if (!req.userId) {
    throw new Error("Authenticated user id is missing");
  }
  return req.userId;
}

export async function hasModeratorAccess(userId: string): Promise<boolean> {
  const allowedEmails = (process.env.MODERATOR_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (allowedEmails.length === 0) return false;

  const [user] = await db.select({ email: authUsersTable.email })
    .from(authUsersTable)
    .where(eq(authUsersTable.id, userId))
    .limit(1);
  const primaryEmail = user?.email.trim().toLowerCase();
  return primaryEmail ? allowedEmails.includes(primaryEmail) : false;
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
