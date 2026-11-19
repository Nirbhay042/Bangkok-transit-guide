import { firebaseAuthEnabled, getFirebaseAuth } from "./firebase";

export async function adminFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (firebaseAuthEnabled && !headers.has("Authorization")) {
    const user = getFirebaseAuth().currentUser;
    if (user?.emailVerified) {
      headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
    }
  }

  return fetch(input, {
    ...init,
    credentials: init.credentials ?? "include",
    headers,
  });
}
