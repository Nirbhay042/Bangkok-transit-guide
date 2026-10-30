import type { NextFunction, Request, Response } from "express";
import { clerkClient, getAuth } from "@clerk/express";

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
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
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
  const userId = getAuth(req).userId;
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
  const allowedEmails = (process.env.MODERATOR_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (allowedEmails.length === 0) return false;

  const user = await clerkClient.users.getUser(userId);
  const primaryEmail = user.emailAddresses
    .find((address) => address.id === user.primaryEmailAddressId)
    ?.emailAddress.trim().toLowerCase();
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
