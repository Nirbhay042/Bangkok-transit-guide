import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { isPwaRunningInstalled } from "./pwa-display-mode";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export function getFirebaseAuth() {
  if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId || !firebaseConfig.appId) {
    throw new Error("Firebase web authentication is not configured for this environment.");
  }
  const installedAppName = "bangkok-transit-guide-installed";
  const apps = getApps();
  const app = isPwaRunningInstalled()
    ? apps.find((candidate) => candidate.name === installedAppName)
      ?? initializeApp(firebaseConfig, installedAppName)
    : apps.find((candidate) => candidate.name === "[DEFAULT]")
      ?? initializeApp(firebaseConfig);
  return getAuth(app);
}
