import { getFirebaseAuth } from "./firebase";

export async function authenticatedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const user = getFirebaseAuth().currentUser;

  if (user?.emailVerified && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
  }

  const requestInit: RequestInit = {
    ...init,
    credentials: init.credentials ?? "include",
    headers,
  };
  const response = await fetch(input, requestInit);

  if (
    response.status !== 401
    || !user?.emailVerified
    || (init.method ?? "GET").toUpperCase() !== "GET"
  ) {
    return response;
  }

  try {
    headers.set("Authorization", `Bearer ${await user.getIdToken(true)}`);
    return await fetch(input, requestInit);
  } catch {
    return response;
  }
}
