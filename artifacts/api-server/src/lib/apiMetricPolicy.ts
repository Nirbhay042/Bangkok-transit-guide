export function apiRouteLabel(routePath: unknown): string {
  if (typeof routePath !== "string"
    || routePath.length > 230
    || !/^\/[A-Za-z0-9_/:{}*.-]*$/.test(routePath)) {
    return "/api/:unmatched";
  }
  return (routePath === "/api" || routePath.startsWith("/api/") ? routePath : `/api${routePath}`).replace(/\/+/g, "/");
}

export function contentLengthBytes(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(Math.floor(parsed), 1_000_000_000) : 0;
}
