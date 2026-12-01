const allowedOrigins = new Set(
  [
    "https://bangkoktransitguide.com",
    "https://bangkoktransitguide.replit.app",
    ...(process.env.ALLOWED_ORIGINS ?? "").split(","),
    ...(process.env.REPLIT_DOMAINS ?? "").split(","),
    process.env.REPLIT_DEV_DOMAIN ?? "",
    ...(process.env.NODE_ENV === "development"
      ? ["http://localhost:25833", "http://127.0.0.1:25833"]
      : []),
  ]
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      try {
        return new URL(value.includes("://") ? value : `https://${value}`).origin.toLowerCase();
      } catch {
        return "";
      }
    })
    .filter(Boolean),
);

export function isAllowedOrigin(origin: string): boolean {
  try {
    return allowedOrigins.has(new URL(origin).origin.toLowerCase());
  } catch {
    return false;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isAllowedApiRequestOrigin(
  method: string,
  origin: string | null | undefined,
  secFetchSite: string | null | undefined,
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return true;
  if (origin !== null && origin !== undefined) {
    return origin !== "null" && isAllowedOrigin(origin);
  }
  return secFetchSite?.toLowerCase() !== "cross-site";
}
