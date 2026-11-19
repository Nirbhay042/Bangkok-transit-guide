import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onIdTokenChanged, signOut as firebaseSignOut, type User as FirebaseUser } from "firebase/auth";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { useAuth as useClerkAuth, useClerk as useClerkSdk, useUser as useClerkUser } from "@clerk/react";
import { getFirebaseAuth } from "./firebase";

export type GuideUser = {
  id: string;
  email: string;
  displayName: string;
  firstName: string;
  fullName: string;
  imageUrl: string | null;
  primaryEmailAddress: { emailAddress: string } | null;
};

type AuthSnapshot = {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  user: GuideUser | null;
  refresh: () => Promise<void>;
  signOut: (options?: { redirectUrl?: string }) => Promise<void>;
  openUserProfile: () => void;
};

const AuthContext = createContext<AuthSnapshot | null>(null);

function toGuideUser(user: FirebaseUser): GuideUser {
  const email = user.email ?? "";
  const displayName = user.displayName || email || "Bangkok traveler";
  return {
    id: user.uid,
    email,
    displayName,
    firstName: displayName.split(/\s+/)[0] ?? "",
    fullName: user.displayName || displayName,
    imageUrl: user.photoURL,
    primaryEmailAddress: email ? { emailAddress: email } : null,
  };
}

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [user, setUser] = useState<GuideUser | null>(null);
  const auth = useMemo(() => getFirebaseAuth(), []);

  useEffect(() => {
    setAuthTokenGetter(async () => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.emailVerified) return null;
      return currentUser.getIdToken();
    });
    const unsubscribe = onIdTokenChanged(auth, (firebaseUser) => {
      setUser(firebaseUser ? toGuideUser(firebaseUser) : null);
      setIsLoaded(true);
    }, () => {
      setUser(null);
      setIsLoaded(true);
    });
    return () => {
      unsubscribe();
      setAuthTokenGetter(null);
    };
  }, [auth]);

  const value = useMemo<AuthSnapshot>(() => ({
    isLoaded,
    isSignedIn: Boolean(auth.currentUser?.emailVerified),
    userId: auth.currentUser?.uid ?? null,
    user,
    refresh: async () => {
      const current = auth.currentUser;
      if (!current) return;
      await current.reload();
      await current.getIdToken(true);
      setUser(toGuideUser(current));
    },
    signOut: async (options) => {
      await firebaseSignOut(auth);
      if (options?.redirectUrl) window.location.assign(options.redirectUrl);
    },
    openUserProfile: () => {
      window.location.assign(`${import.meta.env.BASE_URL}sign-in?mode=forgot`);
    },
  }), [auth, isLoaded, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId } = useClerkAuth();
  const { signOut } = useClerkSdk();
  const { user } = useClerkUser();

  const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? "";
  const displayName = user?.fullName ?? user?.firstName ?? email ?? "Bangkok traveler";
  const guideUser: GuideUser | null = user ? {
    id: user.id,
    email,
    displayName,
    firstName: user.firstName ?? displayName.split(/\s+/)[0] ?? "",
    fullName: user.fullName ?? displayName,
    imageUrl: user.imageUrl || null,
    primaryEmailAddress: email ? { emailAddress: email } : null,
  } : null;
  const value = useMemo<AuthSnapshot>(() => ({
    isLoaded,
    isSignedIn: Boolean(isSignedIn),
    userId: userId ?? null,
    user: guideUser,
    refresh: async () => { await user?.reload(); },
    signOut: async (options) => {
      await signOut({ redirectUrl: options?.redirectUrl ?? (import.meta.env.BASE_URL || "/") });
    },
    openUserProfile: () => window.location.assign(`${import.meta.env.BASE_URL}settings`),
  }), [isLoaded, isSignedIn, userId, guideUser, user, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuthSnapshot() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("Authentication provider is missing.");
  return value;
}

export function useAuth() {
  const { isLoaded, isSignedIn, userId, refresh, signOut } = useAuthSnapshot();
  return { isLoaded, isSignedIn, userId, refresh, signOut };
}

export function useUser() {
  const { isLoaded, user } = useAuthSnapshot();
  return { isLoaded, user };
}

export function useClerk() {
  const { signOut, openUserProfile } = useAuthSnapshot();
  return { signOut, openUserProfile };
}
