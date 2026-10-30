import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type GuideUser = {
  id: string;
  email: string;
  displayName: string;
  firstName: string;
  fullName: string;
  imageUrl: string | null;
  primaryEmailAddress: { emailAddress: string } | null;
};

type AuthContextValue = {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  user: GuideUser | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const authApiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/auth`;

export function authUrl(path: string): string {
  return `${authApiBase}${path.startsWith("/") ? path : `/${path}`}`;
}

function toGuideUser(value: unknown): GuideUser | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    typeof candidate.email !== "string" ||
    typeof candidate.displayName !== "string"
  ) return null;
  return {
    id: candidate.id,
    email: candidate.email,
    displayName: candidate.displayName,
    firstName: candidate.displayName.split(/\s+/)[0] || "",
    fullName: candidate.displayName,
    imageUrl: typeof candidate.imageUrl === "string" ? candidate.imageUrl : null,
    primaryEmailAddress: { emailAddress: candidate.email },
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<GuideUser | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(authUrl("/me"), {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      const body = await response.json().catch(() => null) as { user?: unknown } | null;
      setUser(response.ok ? toGuideUser(body?.user) : null);
    } catch {
      setUser(null);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    try {
      await fetch(authUrl("/logout"), {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
    } catch {
      // The server-side session expires on its own if this request cannot reach it.
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    isLoaded,
    isSignedIn: Boolean(user),
    userId: user?.id ?? null,
    user,
    refresh,
    signOut,
  }), [isLoaded, refresh, signOut, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuthContext(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("Auth hooks must be used inside AuthProvider.");
  return value;
}

export function useAuth() {
  const { isLoaded, isSignedIn, userId, refresh, signOut } = useAuthContext();
  return { isLoaded, isSignedIn, userId, refresh, signOut };
}

export function useUser() {
  const { isLoaded, user } = useAuthContext();
  return { isLoaded, user };
}

export function useClerk() {
  const { signOut } = useAuthContext();
  return { signOut };
}
