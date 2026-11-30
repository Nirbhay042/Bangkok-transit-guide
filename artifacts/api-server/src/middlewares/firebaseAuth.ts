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

  let decoded;
  try {
    decoded = await verifyFirebaseIdToken(token);
  } catch {
    res.status(401).json({ error: "Your sign-in has expired. Please sign in again." });
    return;
  }

  req.firebaseUser = {
    uid: decoded.uid,
    email: decoded.email ?? null,
    displayName: decoded.name ?? null,
    emailVerified: decoded.email_verified === true,
  };
  req.authProvider = "firebase";

  if (req.firebaseUser.emailVerified) {
    try {
      req.userId = await resolveFirebaseAppUserId(req.firebaseUser);
    } catch (error) {
      req.log.error({ err: error }, "Firebase account identity could not be linked");
      res.status(503).json({
        error: "Sign-in is temporarily unavailable while your account is verified. Please try again shortly.",
      });
      return;
    }
  }

  next();
}
