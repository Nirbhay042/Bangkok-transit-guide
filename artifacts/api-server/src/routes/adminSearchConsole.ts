import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import type { Request, Response, NextFunction } from "express";
import { db, siteSettingsTable } from "@workspace/db";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import {
  createSearchConsoleOAuthState,
  dateKeyDaysAgo,
  decryptSearchConsoleSecret,
  encryptSearchConsoleSecret,
  isExpectedSearchConsoleProperty,
  SEARCH_CONSOLE_PROPERTY_URL,
  SEARCH_CONSOLE_REDIRECT_URI,
  summarizeSearchConsoleRows,
  verifySearchConsoleOAuthState,
  type EncryptedSecret,
} from "../lib/adminSearchConsolePolicy";
import { hasAdminAccess, requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { isAllowedOrigin } from "../lib/originPolicy";

const router: IRouter = Router();
const CONNECTION_KEY = "admin_search_console_credentials";
const STATE_COOKIE = "gsc_oauth_state";
const STATE_COOKIE_PATH = "/api/admin/search-console";
const OAUTH_STATE_MAX_AGE = 10 * 60 * 1000;
const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const LATEST_COMPLETE_DATA_DAYS_AGO = 3;

type SearchConsoleCredentials = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

type StoredConnection = {
  propertyUrl: string;
  credentials: EncryptedSecret;
  connectedAt: string;
};

type SearchConsoleRow = {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
};

type GoogleTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getOAuthConfig() {
  const clientId = process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET?.trim() ?? "";
  const sessionSecret = process.env.SESSION_SECRET ?? "";
  return {
    clientId,
    clientSecret,
    sessionSecret,
    configured: Boolean(clientId && clientSecret && sessionSecret.length >= 32),
  };
}

function sameOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin)))
    || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function oauthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: OAUTH_STATE_MAX_AGE,
    path: STATE_COOKIE_PATH,
  };
}

function isEncryptedSecret(value: unknown): value is EncryptedSecret {
  if (!isRecord(value)) return false;
  return value.version === 1
    && typeof value.iv === "string"
    && typeof value.tag === "string"
    && typeof value.ciphertext === "string";
}

async function readStoredConnection(): Promise<StoredConnection | null> {
  const [row] = await db.select({ value: siteSettingsTable.value })
    .from(siteSettingsTable)
    .where(eq(siteSettingsTable.key, CONNECTION_KEY))
    .limit(1);
  const value: unknown = row?.value;
  if (!isRecord(value) || !isEncryptedSecret(value.credentials)) return null;
  if (
    typeof value.propertyUrl !== "string"
    || !isExpectedSearchConsoleProperty(value.propertyUrl)
    || typeof value.connectedAt !== "string"
  ) return null;
  return {
    propertyUrl: value.propertyUrl,
    credentials: value.credentials,
    connectedAt: value.connectedAt,
  };
}

async function readCredentials(
  connection: StoredConnection,
  sessionSecret: string,
): Promise<SearchConsoleCredentials> {
  const parsed: unknown = JSON.parse(decryptSearchConsoleSecret(connection.credentials, sessionSecret));
  if (
    !isRecord(parsed)
    || typeof parsed.accessToken !== "string"
    || typeof parsed.refreshToken !== "string"
    || typeof parsed.expiresAt !== "number"
  ) throw new Error("Stored Search Console credentials are invalid.");
  return {
    accessToken: parsed.accessToken,
    refreshToken: parsed.refreshToken,
    expiresAt: parsed.expiresAt,
  };
}

async function saveConnection(
  actorUserId: string,
  propertyUrl: string,
  credentials: SearchConsoleCredentials,
  connectedAt = new Date().toISOString(),
): Promise<void> {
  const secret = process.env.SESSION_SECRET ?? "";
  const encrypted = encryptSearchConsoleSecret(JSON.stringify(credentials), secret);
  const value: StoredConnection = {
    propertyUrl,
    credentials: encrypted,
    connectedAt,
  };
  await db.insert(siteSettingsTable).values({
    key: CONNECTION_KEY,
    value: value as unknown as Record<string, unknown>,
    updatedBy: actorUserId,
  }).onConflictDoUpdate({
    target: siteSettingsTable.key,
    set: {
      value: value as unknown as Record<string, unknown>,
      updatedBy: actorUserId,
      updatedAt: new Date(),
    },
  });
}

async function exchangeToken(params: URLSearchParams): Promise<GoogleTokenResponse> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  const payload: unknown = await response.json().catch(() => ({}));
  if (!response.ok || !isRecord(payload)) {
    throw new Error(`Google OAuth token request failed with status ${response.status}.`);
  }
  return payload as GoogleTokenResponse;
}

async function googleApi<T>(
  accessToken: string,
  url: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const payload: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Google Search Console API returned status ${response.status}.`);
  }
  return payload as T;
}

async function getUsableAccessToken(
  actorUserId: string,
  connection: StoredConnection,
): Promise<string> {
  const { clientId, clientSecret, sessionSecret } = getOAuthConfig();
  if (!clientId || !clientSecret || sessionSecret.length < 32) {
    throw new Error("Google Search Console OAuth is not configured.");
  }
  const credentials = await readCredentials(connection, sessionSecret);
  if (credentials.expiresAt > Date.now() + 60_000) return credentials.accessToken;

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: credentials.refreshToken,
    grant_type: "refresh_token",
  });
  const refreshed = await exchangeToken(params);
  if (!refreshed.access_token || !refreshed.expires_in) {
    throw new Error("Google could not refresh Search Console access.");
  }
  const updated: SearchConsoleCredentials = {
    accessToken: refreshed.access_token,
    refreshToken: refreshed.refresh_token || credentials.refreshToken,
    expiresAt: Date.now() + refreshed.expires_in * 1000,
  };
  await saveConnection(actorUserId, connection.propertyUrl, updated, connection.connectedAt);
  return updated.accessToken;
}

async function queryAnalytics(
  accessToken: string,
  propertyUrl: string,
  startDate: string,
  endDate: string,
  dimensions: string[] = [],
  rowLimit = 1000,
): Promise<SearchConsoleRow[]> {
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
  const result = await googleApi<{ rows?: SearchConsoleRow[] }>(accessToken, endpoint, {
    method: "POST",
    body: JSON.stringify({
      startDate,
      endDate,
      dimensions,
      rowLimit,
      dataState: "final",
    }),
  });
  return Array.isArray(result.rows) ? result.rows : [];
}

router.get("/admin/search-console/status", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const connection = await readStoredConnection();
    res.json({
      configured: getOAuthConfig().configured,
      productionRuntime: process.env.NODE_ENV === "production",
      connected: Boolean(connection),
      propertyUrl: connection?.propertyUrl ?? null,
      connectedAt: connection?.connectedAt ?? null,
      redirectUri: SEARCH_CONSOLE_REDIRECT_URI,
      scope: SEARCH_CONSOLE_SCOPE,
    });
  } catch (error) {
    req.log.error({ err: error }, "Search Console connection status could not be loaded");
    res.status(503).json({ error: "Search Console connection status is unavailable." });
  }
});

router.post(
  "/admin/search-console/connect",
  requireAuth,
  requireAdmin,
  sameOrigin,
  async (req, res): Promise<void> => {
    const config = getOAuthConfig();
    if (!config.configured) {
      res.status(503).json({ error: "Google Search Console OAuth needs secure server setup first." });
      return;
    }
    if (process.env.NODE_ENV !== "production") {
      res.status(409).json({ error: "Connect Search Console from the published production admin page." });
      return;
    }
    try {
      const state = createSearchConsoleOAuthState(requireUserId(req), config.sessionSecret);
      res.cookie(STATE_COOKIE, state, oauthCookieOptions());
      const query = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: SEARCH_CONSOLE_REDIRECT_URI,
        response_type: "code",
        scope: SEARCH_CONSOLE_SCOPE,
        access_type: "offline",
        prompt: "consent",
        state,
      });
      res.json({ authorizationUrl: `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}` });
    } catch (error) {
      req.log.error({ err: error }, "Search Console authorization could not be started");
      res.status(503).json({ error: "Google Search Console authorization could not be started." });
    }
  },
);

router.get("/admin/search-console/callback", async (req, res): Promise<void> => {
  res.clearCookie(STATE_COOKIE, oauthCookieOptions());
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const cookieState = typeof req.cookies?.[STATE_COOKIE] === "string" ? req.cookies[STATE_COOKIE] as string : "";
  const config = getOAuthConfig();
  const statePayload = state && cookieState === state && config.configured
    ? verifySearchConsoleOAuthState(state, config.sessionSecret)
    : null;
  if (!statePayload || typeof req.query.code !== "string" || req.query.error) {
    res.redirect(302, "/admin?tab=intelligence&searchConsole=error");
    return;
  }

  try {
    if (!(await hasAdminAccess(statePayload.userId))) {
      res.redirect(302, "/admin?tab=intelligence&searchConsole=error");
      return;
    }
    const token = await exchangeToken(new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: req.query.code,
      redirect_uri: SEARCH_CONSOLE_REDIRECT_URI,
      grant_type: "authorization_code",
    }));
    if (!token.access_token || !token.refresh_token || !token.expires_in) {
      throw new Error("Google did not return the offline authorization required for durable access.");
    }

    const properties = await googleApi<{ siteEntry?: Array<{ siteUrl?: string }> }>(
      token.access_token,
      "https://www.googleapis.com/webmasters/v3/sites",
    );
    const propertyUrl = properties.siteEntry?.find(
      (entry) => entry.siteUrl && isExpectedSearchConsoleProperty(entry.siteUrl),
    )?.siteUrl;
    if (!propertyUrl) {
      res.redirect(302, "/admin?tab=intelligence&searchConsole=property-missing");
      return;
    }
    await saveConnection(statePayload.userId, SEARCH_CONSOLE_PROPERTY_URL, {
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt: Date.now() + token.expires_in * 1000,
    });
    await writeAdminAuditEvent(statePayload.userId, "search_console.connected");
    res.redirect(302, "/admin?tab=intelligence&searchConsole=connected");
  } catch (error) {
    req.log.warn({ err: error }, "Search Console account connection failed");
    res.redirect(302, "/admin?tab=intelligence&searchConsole=error");
  }
});

router.post(
  "/admin/search-console/disconnect",
  requireAuth,
  requireAdmin,
  sameOrigin,
  async (req, res): Promise<void> => {
    const actorUserId = requireUserId(req);
    try {
      const connection = await readStoredConnection();
      if (connection) {
        const credentials = await readCredentials(connection, process.env.SESSION_SECRET ?? "");
        const revokeResponse = await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: credentials.refreshToken }),
        });
        if (!revokeResponse.ok && revokeResponse.status !== 400) {
          req.log.warn({ status: revokeResponse.status }, "Google declined Search Console token revocation");
        }
      }
      await db.delete(siteSettingsTable).where(eq(siteSettingsTable.key, CONNECTION_KEY));
      await writeAdminAuditEvent(actorUserId, "search_console.disconnected");
      res.json({ disconnected: true });
    } catch (error) {
      req.log.error({ err: error }, "Search Console account could not be disconnected");
      res.status(503).json({ error: "Search Console could not be disconnected right now." });
    }
  },
);

router.get("/admin/search-console/report", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const connection = await readStoredConnection();
    if (!connection) {
      res.status(409).json({ error: "Connect a verified Search Console property first." });
      return;
    }
    const actorUserId = requireUserId(req);
    const accessToken = await getUsableAccessToken(actorUserId, connection);
    const endDate = dateKeyDaysAgo(LATEST_COMPLETE_DATA_DAYS_AGO);
    const startDate = dateKeyDaysAgo(LATEST_COMPLETE_DATA_DAYS_AGO + 27);
    const [totalsRows, dailyRows, pageRows, queryRows] = await Promise.all([
      queryAnalytics(accessToken, connection.propertyUrl, startDate, endDate),
      queryAnalytics(accessToken, connection.propertyUrl, startDate, endDate, ["date"], 1000),
      queryAnalytics(accessToken, connection.propertyUrl, startDate, endDate, ["page"], 10),
      queryAnalytics(accessToken, connection.propertyUrl, startDate, endDate, ["query"], 10),
    ]);
    const totals = summarizeSearchConsoleRows(totalsRows);
    res.json({
      propertyUrl: connection.propertyUrl,
      startDate,
      endDate,
      generatedAt: new Date().toISOString(),
      totals,
      daily: dailyRows.map((row) => ({
        date: row.keys?.[0] ?? "",
        clicks: Number(row.clicks ?? 0),
        impressions: Number(row.impressions ?? 0),
      })),
      topPages: pageRows.map((row) => ({
        page: row.keys?.[0] ?? "",
        clicks: Number(row.clicks ?? 0),
        impressions: Number(row.impressions ?? 0),
        ctr: Number(row.ctr ?? 0),
        position: Number(row.position ?? 0),
      })),
      topQueries: queryRows.map((row) => ({
        query: row.keys?.[0] ?? "",
        clicks: Number(row.clicks ?? 0),
        impressions: Number(row.impressions ?? 0),
        ctr: Number(row.ctr ?? 0),
        position: Number(row.position ?? 0),
      })),
      note: "Search Console aggregates can omit anonymized queries and recent incomplete days. Google controls final indexing and search reporting.",
    });
  } catch (error) {
    const status = error instanceof Error && error.message.includes("Google Search Console API returned status 401")
      ? 401
      : 502;
    req.log.warn({ err: error, status }, "Search Console report could not be fetched");
    res.status(status).json({
      error: status === 401
        ? "Google access expired or was revoked. Reconnect Search Console."
        : "Search Console report is temporarily unavailable.",
    });
  }
});

export default router;
