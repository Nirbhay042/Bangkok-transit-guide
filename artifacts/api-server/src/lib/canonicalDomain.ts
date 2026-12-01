export const CANONICAL_SITE_ORIGIN = "https://bangkoktransitguide.com";
const LEGACY_REPLIT_HOST = "bangkoktransitguide.replit.app";

export function canonicalRedirectForHost(
  hostname: string,
  originalUrl: string,
  production: boolean,
): string | null {
  if (!production || hostname.trim().toLowerCase() !== LEGACY_REPLIT_HOST) {
    return null;
  }

  const pathname = originalUrl.split(/[?#]/, 1)[0] || "/";
  if (
    pathname === "/admin"
    || pathname.startsWith("/admin/")
    || pathname === "/api/admin"
    || pathname.startsWith("/api/admin/")
  ) {
    return null;
  }

  const safePath = originalUrl.startsWith("/")
    && !originalUrl.startsWith("//")
    && !originalUrl.includes("\\")
    ? originalUrl
    : "/";
  return `${CANONICAL_SITE_ORIGIN}${safePath}`;
}
