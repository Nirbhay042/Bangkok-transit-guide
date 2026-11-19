import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";

let authInstance: Auth | null = null;

export function getFirebaseAdminAuth(): Auth {
  if (authInstance) return authInstance;
  const credential = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!credential) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured.");
  }

  let serviceAccount: Record<string, unknown>;
  try {
    serviceAccount = JSON.parse(credential) as Record<string, unknown>;
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.");
  }

  const app = getApps().find((candidate) => candidate.name === "bangkok-guide-firebase")
    ?? initializeApp({
      credential: cert(serviceAccount as Parameters<typeof cert>[0]),
      projectId: typeof serviceAccount.project_id === "string" ? serviceAccount.project_id : undefined,
    }, "bangkok-guide-firebase");
  authInstance = getAuth(app);
  return authInstance;
}

export async function verifyFirebaseIdToken(token: string) {
  return getFirebaseAdminAuth().verifyIdToken(token, true);
}
