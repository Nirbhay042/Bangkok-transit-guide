export type AdminHealthSignals = {
  databaseAvailable: boolean;
  databaseProbeMs: number | null;
  apiRequests24h: number;
  apiErrors24h: number;
  averageApiMs24h: number | null;
  openIncidents: number;
  webVitals: {
    lcpP75: number | null;
    inpP75: number | null;
    clsP75: number | null;
  };
};

export type AdminHealthAssessment = {
  score: number;
  status: "healthy" | "attention" | "critical";
  components: Array<{
    name: string;
    status: "healthy" | "attention" | "critical" | "no-data";
    summary: string;
  }>;
  limitations: string[];
};

export function assessAdminHealth(signals: AdminHealthSignals): AdminHealthAssessment {
  const errorRate = signals.apiRequests24h > 0
    ? (signals.apiErrors24h / signals.apiRequests24h) * 100
    : null;
  let score = signals.databaseAvailable ? 30 : 0;
  const components: AdminHealthAssessment["components"] = [{
    name: "Database",
    status: signals.databaseAvailable ? "healthy" : "critical",
    summary: signals.databaseAvailable
      ? `Connected${signals.databaseProbeMs === null ? "" : `; current probe ${signals.databaseProbeMs} ms`}.`
      : "The database probe failed.",
  }];

  if (errorRate === null) {
    score += 12.5;
    components.push({
      name: "API reliability",
      status: "no-data",
      summary: "No stored API requests are available for the last 24 hours.",
    });
  } else if (errorRate <= 1) {
    score += 25;
    components.push({
      name: "API reliability",
      status: "healthy",
      summary: `${errorRate.toFixed(2)}% server-error rate over ${signals.apiRequests24h} requests.`,
    });
  } else if (errorRate <= 5) {
    score += 18;
    components.push({
      name: "API reliability",
      status: "attention",
      summary: `${errorRate.toFixed(2)}% server-error rate over ${signals.apiRequests24h} requests.`,
    });
  } else {
    score += 5;
    components.push({
      name: "API reliability",
      status: "critical",
      summary: `${errorRate.toFixed(2)}% server-error rate over ${signals.apiRequests24h} requests.`,
    });
  }

  const latency = signals.averageApiMs24h;
  if (latency === null) {
    score += 7.5;
    components.push({
      name: "API response time",
      status: "no-data",
      summary: "No stored API response-time sample is available.",
    });
  } else if (latency <= 500) {
    score += 15;
    components.push({
      name: "API response time",
      status: "healthy",
      summary: `${Math.round(latency)} ms average over the last 24 hours.`,
    });
  } else if (latency <= 1200) {
    score += 9;
    components.push({
      name: "API response time",
      status: "attention",
      summary: `${Math.round(latency)} ms average over the last 24 hours.`,
    });
  } else {
    score += 4;
    components.push({
      name: "API response time",
      status: "critical",
      summary: `${Math.round(latency)} ms average over the last 24 hours.`,
    });
  }

  const vitals = signals.webVitals;
  const availableVitals = [vitals.lcpP75, vitals.inpP75, vitals.clsP75]
    .filter((value): value is number => value !== null);
  if (availableVitals.length < 3) {
    score += 7.5;
    components.push({
      name: "Frontend experience",
      status: "no-data",
      summary: availableVitals.length
        ? `Only ${availableVitals.length} of 3 Core Web Vitals have samples; enable the separate performance-consent option and collect more data.`
        : "No historical Core Web Vitals samples are available.",
    });
  } else {
    const goodCount = Number(vitals.lcpP75! <= 2500)
      + Number(vitals.inpP75! <= 200)
      + Number(vitals.clsP75! <= 0.1);
    const frontendStatus = goodCount === 3 ? "healthy" : goodCount >= 2 ? "attention" : "critical";
    score += goodCount === 3 ? 15 : goodCount >= 2 ? 10 : 3;
    components.push({
      name: "Frontend experience",
      status: frontendStatus,
      summary: `30-day p75: LCP ${Math.round(vitals.lcpP75!)} ms, INP ${Math.round(vitals.inpP75!)} ms, CLS ${vitals.clsP75!.toFixed(3)}.`,
    });
  }

  if (signals.openIncidents === 0) {
    score += 15;
    components.push({
      name: "Open incidents",
      status: "healthy",
      summary: "No unresolved server incidents were recorded in the last 7 days.",
    });
  } else {
    score += signals.openIncidents <= 2 ? 7 : 0;
    components.push({
      name: "Open incidents",
      status: signals.openIncidents <= 2 ? "attention" : "critical",
      summary: `${signals.openIncidents} unresolved server incident${signals.openIncidents === 1 ? "" : "s"} in the last 7 days.`,
    });
  }

  const boundedScore = Math.round(Math.max(0, Math.min(100, score)));
  return {
    score: boundedScore,
    status: boundedScore >= 85 ? "healthy" : boundedScore >= 60 ? "attention" : "critical",
    components,
    limitations: [
      "This is a rule-based snapshot of database connectivity and stored API metrics, not a full infrastructure, browser, security, or provider audit.",
      "A lack of stored samples is shown as no data; it is not evidence that the system is healthy.",
      "API metrics are best-effort aggregates and can miss samples during restarts or database outages.",
    ],
  };
}

export type TrafficForecast = {
  available: boolean;
  projectedPageViewsNext7Days: number | null;
  previous7DayPageViews: number;
  direction: "increasing" | "stable" | "decreasing" | "insufficient-data";
  confidence: "low" | "medium" | "insufficient-data";
  activeDays: number;
  historicalDays: number;
  reason: string;
};

export type MetricAnomaly = {
  status: "spike" | "drop" | "normal" | "insufficient-data";
  current: number;
  previous: number;
  changePercent: number | null;
};

export type AdminAlertThresholds = {
  enabled: boolean;
  apiErrorRatePercent: number;
  averageApiLatencyMs: number;
  trafficSpikeMultiplier: number;
  rateLimitedRequests: number;
};

export type AdminThresholdAlert = {
  key: "api-error-rate" | "api-latency" | "page-view-spike" | "rate-limited-volume";
  label: string;
  state: "triggered" | "normal" | "no-data" | "disabled";
  currentValue: number | null;
  threshold: number;
  unit: string;
};

export const DEFAULT_ADMIN_ALERT_THRESHOLDS: AdminAlertThresholds = {
  enabled: false,
  apiErrorRatePercent: 5,
  averageApiLatencyMs: 1500,
  trafficSpikeMultiplier: 3,
  rateLimitedRequests: 100,
};

export function compareMetricPeriods(current: number, previous: number, minimumBaseline = 20): MetricAnomaly {
  const safeCurrent = Math.max(0, Number.isFinite(current) ? current : 0);
  const safePrevious = Math.max(0, Number.isFinite(previous) ? previous : 0);
  const changePercent = safePrevious > 0
    ? Math.round(((safeCurrent - safePrevious) / safePrevious) * 100)
    : null;
  if (safePrevious < minimumBaseline) {
    return {
      status: "insufficient-data",
      current: safeCurrent,
      previous: safePrevious,
      changePercent,
    };
  }
  const ratio = safeCurrent / safePrevious;
  const difference = safeCurrent - safePrevious;
  const status = ratio >= 2.5 && difference >= minimumBaseline
    ? "spike"
    : ratio <= 0.3 && safePrevious - safeCurrent >= minimumBaseline
      ? "drop"
      : "normal";
  return { status, current: safeCurrent, previous: safePrevious, changePercent };
}

export function evaluateAdminThresholds(input: {
  settings: AdminAlertThresholds;
  apiRequests24h: number;
  apiErrors24h: number;
  averageApiMs24h: number | null;
  pageViewsToday: number;
  pageViewsPreviousDay: number;
  rateLimitedRequests24h: number;
}): AdminThresholdAlert[] {
  const { settings } = input;
  const disabled = !settings.enabled;
  const apiErrorRatePercent = input.apiRequests24h > 0
    ? (input.apiErrors24h / input.apiRequests24h) * 100
    : null;
  const hasPageViewBaseline = input.pageViewsPreviousDay >= 20;
  const pageViewRatio = hasPageViewBaseline && input.pageViewsPreviousDay > 0
    ? input.pageViewsToday / input.pageViewsPreviousDay
    : null;
  return [
    {
      key: "api-error-rate",
      label: "API server-error rate",
      state: disabled ? "disabled" : apiErrorRatePercent === null ? "no-data"
        : apiErrorRatePercent >= settings.apiErrorRatePercent ? "triggered" : "normal",
      currentValue: apiErrorRatePercent === null ? null : Math.round(apiErrorRatePercent * 100) / 100,
      threshold: settings.apiErrorRatePercent,
      unit: "%",
    },
    {
      key: "api-latency",
      label: "Average API latency",
      state: disabled ? "disabled" : input.averageApiMs24h === null ? "no-data"
        : input.averageApiMs24h >= settings.averageApiLatencyMs ? "triggered" : "normal",
      currentValue: input.averageApiMs24h,
      threshold: settings.averageApiLatencyMs,
      unit: "ms",
    },
    {
      key: "page-view-spike",
      label: "Page-view increase",
      state: disabled ? "disabled" : pageViewRatio === null ? "no-data"
        : pageViewRatio >= settings.trafficSpikeMultiplier ? "triggered" : "normal",
      currentValue: pageViewRatio === null ? null : Math.round(pageViewRatio * 100) / 100,
      threshold: settings.trafficSpikeMultiplier,
      unit: "× previous Bangkok day",
    },
    {
      key: "rate-limited-volume",
      label: "Rate-limited requests (HTTP 429)",
      state: disabled ? "disabled"
        : input.rateLimitedRequests24h >= settings.rateLimitedRequests ? "triggered" : "normal",
      currentValue: input.rateLimitedRequests24h,
      threshold: settings.rateLimitedRequests,
      unit: "requests",
    },
  ];
}

export function calculateTrafficForecast(dailyPageViews: number[]): TrafficForecast {
  const values = dailyPageViews.slice(-30).map((value) =>
    Number.isFinite(value) && value > 0 ? value : 0,
  );
  const activeDays = values.filter((value) => value > 0).length;
  const previous7DayPageViews = values.slice(-7).reduce((sum, value) => sum + value, 0);
  if (values.length < 14 || activeDays < 14) {
    return {
      available: false,
      projectedPageViewsNext7Days: null,
      previous7DayPageViews,
      direction: "insufficient-data",
      confidence: "insufficient-data",
      activeDays,
      historicalDays: values.length,
      reason: "At least 14 active page-view days are needed for a basic trend estimate.",
    };
  }

  const n = values.length;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((sum, value) => sum + value, 0) / n;
  const varianceX = values.reduce((sum, _value, index) => sum + (index - meanX) ** 2, 0);
  const covariance = values.reduce((sum, value, index) => sum + (index - meanX) * (value - meanY), 0);
  const slope = varianceX === 0 ? 0 : covariance / varianceX;
  const intercept = meanY - slope * meanX;
  const observedVariance = values.reduce((sum, value) => sum + (value - meanY) ** 2, 0);
  const residualVariance = values.reduce((sum, value, index) => {
    const predicted = intercept + slope * index;
    return sum + (value - predicted) ** 2;
  }, 0);
  const fit = observedVariance === 0 ? 0 : Math.max(0, Math.min(1, 1 - residualVariance / observedVariance));
  const projectedPageViewsNext7Days = Math.max(0, Math.round(
    Array.from({ length: 7 }, (_, offset) => Math.max(0, intercept + slope * (n + offset)))
      .reduce((sum, value) => sum + value, 0),
  ));
  const averageDaily = meanY;
  const relativeChange = averageDaily > 0 ? slope / averageDaily : 0;
  const direction = relativeChange > 0.025
    ? "increasing"
    : relativeChange < -0.025 ? "decreasing" : "stable";

  return {
    available: true,
    projectedPageViewsNext7Days,
    previous7DayPageViews,
    direction,
    confidence: n >= 28 && fit >= 0.6 ? "medium" : "low",
    activeDays,
    historicalDays: n,
    reason: `Simple linear trend from ${n} daily buckets with ${activeDays} active days; fit R² ${(fit * 100).toFixed(0)}%. Not a seasonal or guaranteed prediction.`,
  };
}

export function validateAdminQuestion(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const question = input.trim();
  if (question.length < 2 || question.length > 500) return null;
  if (containsSensitiveAdminQuestionContent(question)) return null;
  return question;
}

export function containsSensitiveAdminQuestionContent(question: string): boolean {
  const email = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
  const assignedSecret = /\b(password|passphrase|api[_ -]?key|secret|token|authorization|private[_ -]?key)\b\s*[:=]\s*\S+/i;
  const jwt = /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/;
  const commonProviderKey = /\b(?:sk|pk|AIza)[-_][A-Za-z0-9_-]{20,}\b/;
  return email.test(question) || assignedSecret.test(question) || jwt.test(question) || commonProviderKey.test(question);
}

export function sanitizePublicSeoReviewText(summary: string, body: string): string {
  return `${summary}\n${body}`
    .replace(/<[^>]*>/g, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[contact removed]")
    .replace(/\b(?:\+?\d[\d .()-]{7,}\d)\b/g, "[number removed]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
}
