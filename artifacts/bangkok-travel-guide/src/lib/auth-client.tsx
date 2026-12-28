import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onIdTokenChanged, signOut as firebaseSignOut, type User as FirebaseUser } from "firebase/auth";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { getFirebaseAuth } from "./firebase";
import { enforceIdleSignOut } from "./idle-session";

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

  useEffect(() => {
    const currentUser = auth.currentUser;
    if (!isLoaded || !user?.id || currentUser?.uid !== user.id) return;
    return enforceIdleSignOut(auth, currentUser);
  }, [auth, isLoaded, user?.id]);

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

function useAuthSnapshot() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("Authentication provider is missing.");
  return value;
}

export function useAuth() {
  return useAuthSnapshot();
}
