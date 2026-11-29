import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import type {
  AnalyticsEventInput,
  AnalyticsEventInputFeatureKey,
  AnalyticsEventInputLinkKey,
  AnalyticsEventInputPageKey,
  BrowserTelemetryInput,
} from "@workspace/api-client-react";
import { ANALYTICS_FEATURE_EVENT } from "../lib/siteAnalyticsEvents";
import { hasPerformanceConsent, setPerformanceConsent, startBrowserTelemetry } from "../lib/browserTelemetry";
import "./SiteAnalytics.css";

type ConsentChoice = "accepted" | "declined" | null;

const CONSENT_KEY = "btg.analytics.consent.v2";
const VISITOR_KEY = "btg.analytics.visitor.v2";
const LEGACY_VISITOR_KEY = "btg.analytics.visitor.v1";
const SESSION_KEY = "btg.analytics.session.v2";
const SESSION_STARTED_KEY = "btg.analytics.started.v2";
const ACTIVE_SECONDS_KEY = "btg.analytics.active-seconds.v2";
const SESSION_IDLE_MS = 30 * 60 * 1000;
const VISITOR_ID_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const CONSENT_EVENT = "btg-analytics-consent-change";

type StoredVisitor = { id: string; createdAt: number };
type StoredSession = { id: string; lastActivityAt: number };

function getConsentChoice(): ConsentChoice {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "accepted" || value === "declined" ? value : null;
  } catch {
    return null;
  }
}

function createId(): string {
  if (typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

function readVisitorId(): string {
  const now = Date.now();
  try {
    const stored = window.localStorage.getItem(VISITOR_KEY);
    if (stored) {
      const visitor = JSON.parse(stored) as Partial<StoredVisitor>;
      if (
        typeof visitor.id === "string"
        && typeof visitor.createdAt === "number"
        && now - visitor.createdAt < VISITOR_ID_MAX_AGE_MS
      ) {
        return visitor.id;
      }
    }
    const visitor: StoredVisitor = { id: createId(), createdAt: now };
    window.localStorage.setItem(VISITOR_KEY, JSON.stringify(visitor));
    return visitor.id;
  } catch {
    return createId();
  }
}

function readSession(): StoredSession {
  const now = Date.now();
  try {
    const stored = window.sessionStorage.getItem(SESSION_KEY);
    if (stored) {
      const session = JSON.parse(stored) as Partial<StoredSession>;
      if (
        typeof session.id === "string"
        && typeof session.lastActivityAt === "number"
        && now - session.lastActivityAt < SESSION_IDLE_MS
      ) {
        const updated = { id: session.id, lastActivityAt: now };
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated));
        return updated;
      }
    }
    const session = { id: createId(), lastActivityAt: now };
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    window.sessionStorage.setItem(ACTIVE_SECONDS_KEY, "0");
    window.sessionStorage.removeItem(SESSION_STARTED_KEY);
    return session;
  } catch {
    return { id: createId(), lastActivityAt: now };
  }
}

function getPageKey(path: string): AnalyticsEventInputPageKey | null {
  if (path === "/" || path === "") return "home";
  if (path.startsWith("/guide/metro")) return "metro";
  if (path.startsWith("/guide/hotels")) return "hotels";
  if (path.startsWith("/guide/food")) return "food";
  if (path.startsWith("/guide/places")) return "attractions";
  if (path.startsWith("/guide/streets")) return "markets";
  if (path.startsWith("/dashboard")) return "dashboard";
  if (path.startsWith("/profile")) return "profile";
  if (path.startsWith("/trips")) return "trips";
  if (path.startsWith("/community")) return "community";
  if (path.startsWith("/feedback")) return "feedback";
  if (
    path.startsWith("/admin")
    || path.startsWith("/sign-in")
    || path.startsWith("/sign-up")
    || path.startsWith("/privacy-policy")
    || path.startsWith("/terms-of-use")
    || path.startsWith("/settings")
    || path.startsWith("/moderation")
    || path.startsWith("/notifications")
  ) return null;
  return "other";
}

function getDeviceCategory(): NonNullable<AnalyticsEventInput["deviceCategory"]> {
  const ua = navigator.userAgent;
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return "tablet";
  if (/Mobile|Android|iPhone|iPod/i.test(ua)) return "mobile";
  return "desktop";
}

function getBrowserCategory(): NonNullable<AnalyticsEventInput["browserCategory"]> {
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return "edge";
  if (/Firefox\//i.test(ua)) return "firefox";
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return "chrome";
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return "safari";
  return "other";
}

function getSourceCategory(): NonNullable<AnalyticsEventInput["sourceCategory"]> {
  const referrer = document.referrer;
  if (!referrer) return "direct";
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    if (host === window.location.hostname.toLowerCase()) return "direct";
    if (/google\.|bing\.|yahoo\.|duckduckgo\./.test(host)) return "search";
    if (/facebook\.|instagram\.|tiktok\.|pinterest\.|youtube\.|x\.com|twitter\./.test(host)) return "social";
    return "referral";
  } catch {
    return "unknown";
  }
}

function sendEvent(event: AnalyticsEventInput, keepalive = true): void {
  if (getConsentChoice() !== "accepted") return;
  try {
    void fetch("/api/analytics/events", {
      method: "POST",
      credentials: "omit",
      keepalive,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    }).catch(() => undefined);
  } catch {
    // Analytics failures must not interrupt the guide.
  }
}

function getLinkKey(anchor: HTMLAnchorElement): AnalyticsEventInputLinkKey | null {
  try {
    const destination = new URL(anchor.href, window.location.href);
    const explicitKey = anchor.dataset.analyticsLink;
    const approvedKeys: AnalyticsEventInputLinkKey[] = [
      "home", "metro", "hotels", "food", "attractions", "markets", "dashboard", "profile",
      "trips", "community", "feedback", "other", "external", "google_maps", "hotel_booking",
      "download", "social", "route_planner", "other_button",
    ];
    if (explicitKey && approvedKeys.includes(explicitKey as AnalyticsEventInputLinkKey)) {
      return explicitKey as AnalyticsEventInputLinkKey;
    }
    if (anchor.hasAttribute("download")) return "download";
    if (destination.origin !== window.location.origin) {
      const host = destination.hostname.toLowerCase();
      if (host === "maps.app.goo.gl" || host === "goo.gl"
        || host.includes("maps.google.") || (host === "google.com" && destination.pathname.startsWith("/maps"))) {
        return "google_maps";
      }
      if (/booking\.com$|agoda\.com$|expedia\.com$|hotels\.com$|trip\.com$/.test(host)) {
        return "hotel_booking";
      }
      if (/facebook\.com$|instagram\.com$|youtube\.com$|tiktok\.com$|pinterest\.com$|x\.com$|twitter\.com$/.test(host)) {
        return "social";
      }
      return "external";
    }
    if (destination.pathname === window.location.pathname
      && destination.search === window.location.search) return null;
    return getPageKey(destination.pathname);
  } catch {
    return null;
  }
}

function addActiveSeconds(seconds: number): number {
  const increment = Math.max(0, Math.floor(seconds));
  try {
    const stored = Number(window.sessionStorage.getItem(ACTIVE_SECONDS_KEY) ?? 0);
    const current = Number.isFinite(stored) ? stored : 0;
    const next = Math.min(16 * 60 * 60, current + increment);
    window.sessionStorage.setItem(ACTIVE_SECONDS_KEY, String(next));
    return next;
  } catch {
    return increment;
  }
}

function flushPageDuration(
  pageKey: AnalyticsEventInputPageKey,
  pendingSeconds: number,
): void {
  const durationSeconds = Math.min(60, Math.floor(pendingSeconds));
  if (durationSeconds < 1) return;
  const identity = ensureSessionStarted(pageKey);
  if (!identity) return;
  sendEvent({ ...identity, eventType: "page_duration", pageKey, durationSeconds });
}

function ensureSessionStarted(pageKey: AnalyticsEventInputPageKey) {
  if (getConsentChoice() !== "accepted") return null;
  const visitorId = readVisitorId();
  const session = readSession();
  try {
    if (window.sessionStorage.getItem(SESSION_STARTED_KEY) !== session.id) {
      window.sessionStorage.setItem(SESSION_STARTED_KEY, session.id);
      sendEvent({
        visitorId,
        sessionId: session.id,
        eventType: "session_start",
        pageKey,
        deviceCategory: getDeviceCategory(),
        browserCategory: getBrowserCategory(),
        sourceCategory: getSourceCategory(),
      });
    }
  } catch {
    // The page view is still useful if browser storage is unavailable.
  }
  return { visitorId, sessionId: session.id };
}

async function setConsentChoice(choice: Exclude<ConsentChoice, null>): Promise<boolean> {
  let deletionSucceeded = true;
  if (choice === "declined") {
    setPerformanceConsent(false);
    window.localStorage.setItem(CONSENT_KEY, choice);
    window.dispatchEvent(new Event(CONSENT_EVENT));
    try {
      for (const visitorKey of [VISITOR_KEY, LEGACY_VISITOR_KEY]) {
        const stored = window.localStorage.getItem(visitorKey);
        const visitor = stored ? JSON.parse(stored) as Partial<StoredVisitor> : null;
        if (typeof visitor?.id === "string") {
          const response = await fetch("/api/analytics/forget", {
            method: "POST",
            credentials: "omit",
            keepalive: true,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ visitorId: visitor.id }),
          });
          if (response.ok) window.localStorage.removeItem(visitorKey);
          else deletionSucceeded = false;
        } else {
          window.localStorage.removeItem(visitorKey);
        }
      }
    } catch {
      deletionSucceeded = false;
    }
    window.sessionStorage.removeItem(SESSION_KEY);
    window.sessionStorage.removeItem(SESSION_STARTED_KEY);
    window.sessionStorage.removeItem(ACTIVE_SECONDS_KEY);
    return deletionSucceeded;
  }
  window.localStorage.setItem(CONSENT_KEY, choice);
  window.dispatchEvent(new Event(CONSENT_EVENT));
  return true;
}

export function AnalyticsPreferences() {
  const [choice, setChoice] = useState<ConsentChoice>(() => getConsentChoice());
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [performanceAllowed, setPerformanceAllowed] = useState(hasPerformanceConsent);

  useEffect(() => {
    const update = () => {
      setChoice(getConsentChoice());
      setPerformanceAllowed(hasPerformanceConsent());
    };
    window.addEventListener(CONSENT_EVENT, update);
    return () => window.removeEventListener(CONSENT_EVENT, update);
  }, []);

  useEffect(() => {
    const onFeatureUse = (event: Event) => {
      const featureKey = (event as CustomEvent<AnalyticsEventInputFeatureKey>).detail;
      const allowedFeatures: AnalyticsEventInputFeatureKey[] = [
        "route_planner",
        "directory_search",
        "nearby_places",
        "metro_route",
        "trip_planner",
        "save_favorite",
        "review",
        "community",
      ];
      if (!allowedFeatures.includes(featureKey)) return;
      const pageKey = getPageKey(window.location.pathname);
      if (!pageKey) return;
      const identity = ensureSessionStarted(pageKey);
      if (identity) {
        sendEvent({ ...identity, eventType: "feature_use", pageKey, featureKey });
        sendEvent({ ...identity, eventType: "button_click", pageKey, featureKey });
      }
    };
    window.addEventListener(ANALYTICS_FEATURE_EVENT, onFeatureUse);
    return () => window.removeEventListener(ANALYTICS_FEATURE_EVENT, onFeatureUse);
  }, []);

  async function updateChoice(nextChoice: Exclude<ConsentChoice, null>) {
    setSaving(true);
    const deleted = await setConsentChoice(nextChoice);
    setChoice(nextChoice);
    setStatus(nextChoice === "accepted"
      ? "Anonymous analytics are enabled."
      : deleted
        ? "Analytics and performance collection are off. Identifier-linked analytics were deleted or there was no data to delete. Unlinked performance samples expire within the retention period."
        : "Analytics are off, but deletion could not be confirmed. Retry this action while online.");
    setSaving(false);
  }

  return (
    <div className="analytics-preferences">
      <p>
        Optional analytics: <strong>{choice === "accepted" ? "enabled" : choice === "declined" ? "disabled" : "not selected"}</strong>.
        Includes country only, approved page/link categories and active session time. No IP address is stored.
      </p>
      <button type="button" disabled={saving} onClick={() => void updateChoice("accepted")}>
        Allow analytics
      </button>
      <button type="button" disabled={saving} onClick={() => void updateChoice("declined")}>
        Turn off and delete my analytics
      </button>
      <label className="analytics-performance-choice">
        <input
          type="checkbox"
          checked={choice === "accepted" && performanceAllowed}
          disabled={choice !== "accepted" || saving}
          onChange={(event) => setPerformanceConsent(event.target.checked)}
        />
        Also share anonymous page-speed and reliability samples. This is a separate opt-in; no error messages, URLs or account identifiers are sent.
      </label>
      {status && <p className="analytics-preferences-status" role="status" aria-live="polite">{status}</p>}
    </div>
  );
}

export function SiteAnalyticsManager() {
  const [location] = useLocation();
  const [choice, setChoice] = useState<ConsentChoice>(() => getConsentChoice());
  const currentPageRef = useRef<AnalyticsEventInputPageKey | null>(null);
  const previousTickRef = useRef(Date.now());
  const pendingPageSecondsRef = useRef(0);
  const initialDocumentPageRef = useRef(getPageKey(window.location.pathname));
  const initialDocumentPathRef = useRef(window.location.pathname);
  const performanceNavigationEndedRef = useRef(false);
  const [performanceConsentVersion, setPerformanceConsentVersion] = useState(0);
  const [sharePerformance, setSharePerformance] = useState(false);

  useEffect(() => {
    const update = () => {
      setChoice(getConsentChoice());
      setPerformanceConsentVersion((value) => value + 1);
    };
    window.addEventListener(CONSENT_EVENT, update);
    return () => window.removeEventListener(CONSENT_EVENT, update);
  }, []);

  useEffect(() => {
    if (window.location.pathname !== initialDocumentPathRef.current) {
      performanceNavigationEndedRef.current = true;
    }
    if (choice !== "accepted" || !hasPerformanceConsent()) return;
    const pageKey = initialDocumentPageRef.current;
    const allowedPages: BrowserTelemetryInput["pageKey"][] = [
      "home", "metro", "hotels", "food", "attractions", "markets", "dashboard", "feedback", "other",
    ];
    if (!pageKey || !allowedPages.includes(pageKey as BrowserTelemetryInput["pageKey"])
      || performanceNavigationEndedRef.current
      || getPageKey(location) !== pageKey) return;
    const category = getDeviceCategory();
    const device = category === "mobile" || category === "tablet" ? category : "desktop";
    startBrowserTelemetry(pageKey as BrowserTelemetryInput["pageKey"], device, () => (
      getConsentChoice() === "accepted"
      && hasPerformanceConsent()
      && !performanceNavigationEndedRef.current
      && window.location.pathname === initialDocumentPathRef.current
    ));
  }, [choice, location, performanceConsentVersion]);

  useEffect(() => {
    const nextPage = getPageKey(location);
    const previousPage = currentPageRef.current;
    const now = Date.now();
    if (choice === "accepted" && previousPage) {
      if (document.visibilityState === "visible") {
        const elapsedSeconds = Math.max(
          0,
          Math.min(60, Math.floor((now - previousTickRef.current) / 1000)),
        );
        if (elapsedSeconds > 0) {
          const activeSeconds = addActiveSeconds(elapsedSeconds);
          pendingPageSecondsRef.current += elapsedSeconds;
          const identity = ensureSessionStarted(previousPage);
          if (identity) {
            sendEvent({
              ...identity,
              eventType: "heartbeat",
              pageKey: previousPage,
              durationSeconds: activeSeconds,
            });
          }
        }
      }
      flushPageDuration(previousPage, pendingPageSecondsRef.current);
      pendingPageSecondsRef.current = 0;
    }
    previousTickRef.current = now;
    currentPageRef.current = choice === "accepted" ? nextPage : null;
    if (choice !== "accepted") {
      pendingPageSecondsRef.current = 0;
      return;
    }
    if (!nextPage) return;

    const identity = ensureSessionStarted(nextPage);
    if (!identity) return;
    sendEvent({ ...identity, eventType: "page_view", pageKey: nextPage });
  }, [choice, location]);

  useEffect(() => {
    if (choice !== "accepted") return;
    previousTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const visible = document.visibilityState === "visible";
      const elapsedSeconds = visible
        ? Math.max(0, Math.min(60, Math.floor((now - previousTickRef.current) / 1000)))
        : 0;
      previousTickRef.current = now;

      const pageKey = currentPageRef.current;
      if (!visible || !pageKey || getConsentChoice() !== "accepted") return;
      const identity = ensureSessionStarted(pageKey);
      if (!identity) return;

      const activeSeconds = addActiveSeconds(elapsedSeconds);
      pendingPageSecondsRef.current += elapsedSeconds;
      flushPageDuration(pageKey, pendingPageSecondsRef.current);
      pendingPageSecondsRef.current = 0;
      sendEvent({
        ...identity,
        eventType: "heartbeat",
        pageKey,
        durationSeconds: activeSeconds,
      });
    }, 30_000);

    const finishSession = () => {
      const pageKey = currentPageRef.current;
      if (!pageKey || getConsentChoice() !== "accepted") return;
      const identity = ensureSessionStarted(pageKey);
      if (!identity) return;
      let durationSeconds = 0;
      if (document.visibilityState === "visible") {
        const elapsedSeconds = Math.max(
          0,
          Math.min(60, Math.floor((Date.now() - previousTickRef.current) / 1000)),
        );
        durationSeconds = addActiveSeconds(elapsedSeconds);
        pendingPageSecondsRef.current += elapsedSeconds;
      } else {
        try {
          durationSeconds = Number(window.sessionStorage.getItem(ACTIVE_SECONDS_KEY) ?? 0);
          if (!Number.isFinite(durationSeconds)) durationSeconds = 0;
        } catch {
          durationSeconds = 0;
        }
      }
      flushPageDuration(pageKey, pendingPageSecondsRef.current);
      pendingPageSecondsRef.current = 0;
      previousTickRef.current = Date.now();
      sendEvent({ ...identity, eventType: "session_end", pageKey, durationSeconds });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") finishSession();
      else previousTickRef.current = Date.now();
    };
    window.addEventListener("pagehide", finishSession);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", finishSession);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [choice]);

  useEffect(() => {
    if (choice !== "accepted") return;
    const onAnchorClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const pageKey = currentPageRef.current;
      const linkKey = getLinkKey(anchor);
      if (!pageKey || !linkKey) return;
      const identity = ensureSessionStarted(pageKey);
      if (identity) sendEvent({ ...identity, eventType: "link_click", pageKey, linkKey });
    };
    document.addEventListener("click", onAnchorClick, true);
    return () => document.removeEventListener("click", onAnchorClick, true);
  }, [choice]);

  if (choice !== null) return null;

  return (
    <aside className="analytics-consent-banner" aria-label="Optional analytics preference">
      <div>
        <strong>Optional anonymous analytics</strong>
        <p>
          Country only (not city), page names, link categories and session time—no IP, searches, account details or passwords.{" "}
          <Link href="/privacy-policy">Privacy Policy</Link>
        </p>
        <label className="analytics-performance-choice">
          <input type="checkbox" checked={sharePerformance} onChange={(event) => setSharePerformance(event.target.checked)} />
          Also share anonymous page-speed and reliability samples.
        </label>
      </div>
      <div className="analytics-consent-actions">
        <button type="button" className="analytics-consent-decline" onClick={() => void setConsentChoice("declined")}>
          Decline
        </button>
        <button type="button" className="analytics-consent-accept" onClick={() => {
          setPerformanceConsent(sharePerformance);
          void setConsentChoice("accepted");
        }}>
          Allow analytics
        </button>
      </div>
    </aside>
  );
}
