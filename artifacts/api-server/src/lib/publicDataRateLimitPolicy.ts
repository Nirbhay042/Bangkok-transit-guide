export type PublicDataRateLimitRule = {
  scope: string;
  maximum: number;
  windowMs: number;
};

const WINDOW_MS = 60_000;

const PUBLIC_DATA_READ_RULES: Record<string, PublicDataRateLimitRule> = {
  "GET /areas": { scope: "area-directory", maximum: 20, windowMs: WINDOW_MS },
  "GET /metro/lines": { scope: "metro-line-directory", maximum: 10, windowMs: WINDOW_MS },
  "GET /metro/timetable": { scope: "metro-timetable", maximum: 30, windowMs: WINDOW_MS },
};

export function getPublicDataRateLimitRule(
  method: string,
  path: string,
): PublicDataRateLimitRule | null {
  if (method.toUpperCase() === "GET" && /^\/areas\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) {
    return { scope: "area-guide-detail", maximum: 18, windowMs: WINDOW_MS };
  }
  return PUBLIC_DATA_READ_RULES[`${method.toUpperCase()} ${path}`] ?? null;
}
