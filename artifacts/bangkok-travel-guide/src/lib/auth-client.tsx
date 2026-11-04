import {
  useAuth as useClerkAuth,
  useClerk as useClerkSdk,
  useUser as useClerkUser,
} from "@clerk/react";

export type GuideUser = {
  id: string;
  email: string;
  displayName: string;
  firstName: string;
  fullName: string;
  imageUrl: string | null;
  primaryEmailAddress: { emailAddress: string } | null;
};

/**
 * Kept as a single bridge for components that predate Clerk.
 * Clerk is the only authentication/session source for the web app.
 */
export function useAuth() {
  const { isLoaded, isSignedIn, userId } = useClerkAuth();
  const { signOut } = useClerkSdk();
  const { user } = useClerkUser();

  return {
    isLoaded,
    isSignedIn: Boolean(isSignedIn),
    userId: userId ?? null,
    refresh: async () => {
      await user?.reload();
    },
    signOut: async () => {
      await signOut({ redirectUrl: import.meta.env.BASE_URL || "/" });
    },
  };
}

export function useUser() {
  const { isLoaded, user } = useClerkUser();
  const email = user?.primaryEmailAddress?.emailAddress
    ?? user?.emailAddresses[0]?.emailAddress
    ?? "";
  const displayName = user?.fullName
    ?? user?.firstName
    ?? email
    ?? "Bangkok traveler";

  const guideUser: GuideUser | null = user
    ? {
        id: user.id,
        email,
        displayName,
        firstName: user.firstName ?? displayName.split(/\s+/)[0] ?? "",
        fullName: user.fullName ?? displayName,
        imageUrl: user.imageUrl || null,
        primaryEmailAddress: email ? { emailAddress: email } : null,
      }
    : null;

  return { isLoaded, user: guideUser };
}

export function useClerk() {
  const clerk = useClerkSdk();
  return {
    signOut: async () => {
      await clerk.signOut({ redirectUrl: import.meta.env.BASE_URL || "/" });
    },
  };
}
