import type { NextFunction, Request, Response } from "express";
import { verifyFirebaseIdToken } from "../lib/firebaseAdmin";
import { resolveFirebaseAppUserId } from "../lib/firebaseIdentity";

declare global {
  namespace Express {
    interface Request {
      firebaseUser?: {
        uid: string;
        email: string | null;
        displayName: string | null;
        emailVerified: boolean;
      };
      authProvider?: "firebase";
    }
  }
}

function bearerToken(req: Request): string | null {
  const value = req.get("authorization");
  const match = value?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export async function firebaseAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = bearerToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await verifyFirebaseIdToken(token);
    req.firebaseUser = {
      uid: decoded.uid,
      email: decoded.email ?? null,
      displayName: decoded.name ?? null,
      emailVerified: decoded.email_verified === true,
    };
    req.authProvider = "firebase";
    if (req.firebaseUser.emailVerified) {
      req.userId = await resolveFirebaseAppUserId(req.firebaseUser);
    }
    next();
  } catch {
    res.status(401).json({ error: "Your sign-in has expired. Please sign in again." });
  }
}
