import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const FREE_METRO_CALCULATIONS_PER_DAY = 10;
export const FREE_BUS_SEARCHES_PER_DAY = 10;
export const METRO_VISITOR_COOKIE = "bkk_metro_visitor";
export const METRO_VISITOR_COOKIE_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export function getMetroUsageDecision(
  usedBefore: number,
  premium: boolean,
  limit = FREE_METRO_CALCULATIONS_PER_DAY,
): { allowed: boolean; premium: boolean; used: number; remaining: number | null } {
  if (premium) return { allowed: true, premium: true, used: 0, remaining: null };
  const safeUsed = Number.isSafeInteger(usedBefore) ? Math.max(0, usedBefore) : 0;
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 ? limit : FREE_METRO_CALCULATIONS_PER_DAY;
  const allowed = safeUsed < safeLimit;
  const used = allowed ? safeUsed + 1 : safeUsed;
  return {
    allowed,
    premium: false,
    used,
    remaining: Math.max(0, safeLimit - used),
  };
}

export function createSignedMetroVisitorId(secret: string): { id: string; cookieValue: string } {
  const id = randomBytes(32).toString("base64url");
  return { id, cookieValue: `${id}.${signVisitorId(id, secret)}` };
}

export function verifySignedMetroVisitorId(
  cookieValue: string | undefined,
  secret: string,
): string | null {
  if (!cookieValue || cookieValue.length > 128) return null;
  const [id, signature, extra] = cookieValue.split(".");
  if (extra !== undefined || !/^[A-Za-z0-9_-]{40,48}$/.test(id ?? "") || !/^[a-f\d]{64}$/i.test(signature ?? "")) {
    return null;
  }

  const expected = Buffer.from(signVisitorId(id, secret), "hex");
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected) ? id : null;
}

export function hashMetroSubject(
  kind: "account" | "visitor",
  identifier: string,
  secret: string,
  feature: "metro" | "bus" = "metro",
): string {
  return createHmac("sha256", secret)
    .update(`bangkok-transit-guide:${feature}:${kind}:${identifier}`)
    .digest("hex");
}

export function hashMetroIdentity(subjectHashes: string[], secret: string): string {
  return createHmac("sha256", secret)
    .update([...subjectHashes].sort().join(":"))
    .digest("hex");
}

export function getBangkokUsageDate(value = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: "year" | "month" | "day") => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function getNextBangkokMidnight(usageDate: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(usageDate)) {
    throw new Error("A valid Bangkok calendar date is required.");
  }
  const [year, month, day] = usageDate.split("-").map(Number);
  const nextMidnightUtc = Date.UTC(year, month - 1, day + 1) - 7 * 60 * 60 * 1000;
  return new Date(nextMidnightUtc);
}

export function getMetroUsageRetentionCutoff(usageDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(usageDate)) {
    throw new Error("A valid Bangkok calendar date is required.");
  }
  const cutoff = new Date(`${usageDate}T00:00:00.000Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 89);
  return cutoff.toISOString().slice(0, 10);
}

function signVisitorId(id: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`bangkok-transit-guide:metro-visitor:${id}`)
    .digest("hex");
}
