import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import type {
  AggregateAnalyticsEventInput,
  AggregateAnalyticsEventInputFeatureKey,
  AggregateAnalyticsEventInputPageKey,
} from "@workspace/api-client-react";
import { ANALYTICS_FEATURE_EVENT } from "../lib/siteAnalyticsEvents";
import "./SiteAnalytics.css";

const ANALYTICS_OPT_OUT_KEY = "btg.analytics.opt-out.v1";
const LEGACY_CONSENT_KEY = "btg.analytics.consent.v2";
const LEGACY_STORAGE_KEYS = [
  "btg.analytics.visitor.v2",
  "btg.analytics.visitor.v1",
  "btg.analytics.session.v2",
  "btg.analytics.started.v2",
  "btg.analytics.active-seconds.v2",
  "btg.performance.consent.v1",
];
const PREFERENCE_EVENT = "btg-analytics-preference-change";
const allowedFeatures: AggregateAnalyticsEventInputFeatureKey[] = [
  "route_planner",
  "directory_search",
  "nearby_places",
  "metro_route",
  "trip_planner",
  "save_favorite",
  "review",
  "community",
];

let memoryOptOut = false;

function hasBrowserPrivacySignal(): boolean {
  const privacyNavigator = navigator as Navigator & { globalPrivacyControl?: boolean };
  return privacyNavigator.globalPrivacyControl === true
    || navigator.doNotTrack === "1"
    || navigator.doNotTrack?.toLowerCase() === "yes";
}

function isAnalyticsOptedOut(): boolean {
  if (hasBrowserPrivacySignal() || memoryOptOut) return true;
  try {
    return window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

function clearLegacyAnalyticsStorage(): void {
  try {
    if (
      window.localStorage.getItem(LEGACY_CONSENT_KEY) === "declined"
      && window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY) !== "1"
    ) {
      window.localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1");
    }
    window.localStorage.removeItem(LEGACY_CONSENT_KEY);
    for (const key of LEGACY_STORAGE_KEYS) window.localStorage.removeItem(key);
  } catch {
    // The new tracker never reads or writes visitor/session identifiers.
  }
  try {
    window.sessionStorage.removeItem("btg.analytics.session.v2");
    window.sessionStorage.removeItem("btg.analytics.started.v2");
    window.sessionStorage.removeItem("btg.analytics.active-seconds.v2");
  } catch {
    // Browser storage is optional.
  }
}

function setAnalyticsOptOut(optedOut: boolean): void {
  memoryOptOut = optedOut;
  try {
    if (optedOut) window.localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1");
    else window.localStorage.removeItem(ANALYTICS_OPT_OUT_KEY);
  } catch {
    // Keep the choice active in this page even if persistent storage is blocked.
  }
  window.dispatchEvent(new Event(PREFERENCE_EVENT));
}

function getPageKey(path: string): AggregateAnalyticsEventInputPageKey | null {
  if (path === "/" || path === "") return "home";
  if (path.startsWith("/guide/metro")) return "metro";
  if (path.startsWith("/guide/hotels")) return "hotels";
  if (path.startsWith("/guide/restaurants") || path.startsWith("/guide/food")) return "food";
  if (path.startsWith("/guide/attractions") || path.startsWith("/guide/places")) return "attractions";
  if (path.startsWith("/guide/markets") || path.startsWith("/guide/streets")) return "markets";
  if (path === "/guide" || path.startsWith("/map") || path.startsWith("/dashboard")) return "metro";
  if (path.startsWith("/profile")) return "profile";
  if (path.startsWith("/plan-a-trip") || path.startsWith("/trips")) return "trips";
  if (path.startsWith("/community")) return "community";
  if (path.startsWith("/feedback")) return "feedback";
  if (
    path.startsWith("/admin")
    || path.startsWith("/sign-in")
    || path.startsWith("/sign-up")
    || path.startsWith("/privacy-policy")
    || path.startsWith("/privacy-preferences")
    || path.startsWith("/terms-of-use")
    || path.startsWith("/settings")
    || path.startsWith("/moderation")
    || path.startsWith("/notifications")
  ) return null;
  return "other";
}

function sendAggregateEvent(event: AggregateAnalyticsEventInput): void {
  if (isAnalyticsOptedOut()) return;
  try {
    void fetch("/api/analytics/events", {
      method: "POST",
      credentials: "omit",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    }).catch(() => undefined);
  } catch {
    // Analytics failures must not interrupt the guide.
  }
}

function onFeatureUse(event: Event, pageKey: AggregateAnalyticsEventInputPageKey | null): void {
  if (!pageKey) return;
  const featureKey = (event as CustomEvent<AggregateAnalyticsEventInputFeatureKey>).detail;
  if (!allowedFeatures.includes(featureKey)) return;
  sendAggregateEvent({ eventType: "feature_use", pageKey, featureKey });
}

export function AnalyticsPreferences() {
  const [optedOut, setOptedOut] = useState(() => isAnalyticsOptedOut());
  const [status, setStatus] = useState("");
  const privacySignal = hasBrowserPrivacySignal();

  useEffect(() => {
    clearLegacyAnalyticsStorage();
    const update = () => setOptedOut(isAnalyticsOptedOut());
    window.addEventListener(PREFERENCE_EVENT, update);
    return () => window.removeEventListener(PREFERENCE_EVENT, update);
  }, []);

  function updateChoice(nextOptedOut: boolean) {
    if (!nextOptedOut && privacySignal) return;
    setAnalyticsOptOut(nextOptedOut);
    setOptedOut(nextOptedOut);
    setStatus(nextOptedOut
      ? "Aggregate analytics are off on this device. Existing fully aggregated totals cannot be linked back to one visitor."
      : "Aggregate analytics are on. No visitor or session identifier is used.");
  }

  return (
    <div className="analytics-preferences">
      <p>
        Aggregate analytics are <strong>{optedOut ? "off" : "on"}</strong>. Only country, approved page
        categories and feature-use counts are collected; no analytics cookies, visitor IDs, session IDs
        or account links are used.
      </p>
      {privacySignal && <p className="analytics-preferences-note">Your browser’s Do Not Track or Global Privacy Control signal keeps analytics off.</p>}
      <div className="analytics-preferences-actions">
        <button type="button" disabled={optedOut || privacySignal} onClick={() => updateChoice(true)}>
          Turn off analytics
        </button>
        <button type="button" disabled={!optedOut || privacySignal} onClick={() => updateChoice(false)}>
          Turn on aggregate analytics
        </button>
      </div>
      <p className="analytics-preferences-note">
        Your choice is stored only as a local preference. If browser storage is blocked, turning analytics
        off applies for this page session. See the <Link href="/privacy-policy">Privacy Policy</Link>.
      </p>
      {status && <p className="analytics-preferences-status" role="status" aria-live="polite">{status}</p>}
    </div>
  );
}

export function SiteAnalyticsManager() {
  const [location] = useLocation();

  useEffect(() => {
    clearLegacyAnalyticsStorage();
  }, []);

  useEffect(() => {
    const pageKey = getPageKey(location);
    if (pageKey) sendAggregateEvent({ eventType: "page_view", pageKey });
  }, [location]);

  useEffect(() => {
    const handler = (event: Event) => onFeatureUse(event, getPageKey(location));
    window.addEventListener(ANALYTICS_FEATURE_EVENT, handler);
    return () => window.removeEventListener(ANALYTICS_FEATURE_EVENT, handler);
  }, [location]);

  return null;
}
