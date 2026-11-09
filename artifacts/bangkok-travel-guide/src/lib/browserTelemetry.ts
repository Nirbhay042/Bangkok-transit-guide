import type { BrowserTelemetryInput, BrowserTelemetryMetric } from "@workspace/api-client-react";

const PERFORMANCE_CONSENT_KEY = "btg.performance.consent.v1";
const CONSENT_EVENT = "btg-analytics-consent-change";
let started = false;

export function hasPerformanceConsent(): boolean {
  try {
    return window.localStorage.getItem(PERFORMANCE_CONSENT_KEY) === "accepted";
  } catch {
    return false;
  }
}

export function setPerformanceConsent(allowed: boolean): void {
  try {
    window.localStorage.setItem(PERFORMANCE_CONSENT_KEY, allowed ? "accepted" : "declined");
    window.dispatchEvent(new Event(CONSENT_EVENT));
  } catch {
    // Optional measurements stay off when the browser cannot store consent.
  }
}

export function startBrowserTelemetry(
  pageKey: BrowserTelemetryInput["pageKey"],
  device: BrowserTelemetryInput["device"],
  maySend: () => boolean,
): void {
  if (started) return;
  started = true;
  // A document is sampled once. Previously accepted analytics alone is not performance consent.
  if (Math.random() >= 0.2) return;
  const sent = new Set<string>();
  const send = (name: BrowserTelemetryMetric["name"], value: number) => {
    if (!maySend() || !hasPerformanceConsent() || sent.has(name) || !Number.isFinite(value)) return;
    sent.add(name);
    const body: BrowserTelemetryInput = {
      consent: true,
      pageKey,
      device,
      metrics: [{ name, value }],
    };
    void fetch("/api/telemetry/browser", {
      method: "POST",
      credentials: "omit",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => undefined);
  };
  void import("web-vitals").then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
    const report = (metric: { name: BrowserTelemetryMetric["name"]; value: number }) => send(metric.name, metric.value);
    onCLS(report);
    onFCP(report);
    onINP(report);
    onLCP(report);
    onTTFB(report);
  }).catch(() => undefined);
  window.addEventListener("error", (event) => {
    if (event.target instanceof HTMLImageElement) send("IMAGE_ERROR", 1);
    else if (event instanceof ErrorEvent) send("JS_ERROR", 1);
  }, true);
  window.addEventListener("unhandledrejection", () => send("REJECTION", 1));
}
