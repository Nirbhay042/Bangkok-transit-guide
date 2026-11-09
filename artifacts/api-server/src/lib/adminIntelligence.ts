export type AdminHealthSignals = {
  databaseAvailable: boolean;
  databaseProbeMs: number | null;
  apiRequests24h: number;
  apiErrors24h: number;
  averageApiMs24h: number | null;
  openIncidents: number;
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
  let score = signals.databaseAvailable ? 35 : 0;
  const components: AdminHealthAssessment["components"] = [{
    name: "Database",
    status: signals.databaseAvailable ? "healthy" : "critical",
    summary: signals.databaseAvailable
      ? `Connected${signals.databaseProbeMs === null ? "" : `; current probe ${signals.databaseProbeMs} ms`}.`
      : "The database probe failed.",
  }];

  if (errorRate === null) {
    score += 10;
    components.push({
      name: "API reliability",
      status: "no-data",
      summary: "No stored API requests are available for the last 24 hours.",
    });
  } else if (errorRate <= 1) {
    score += 30;
    components.push({
      name: "API reliability",
      status: "healthy",
      summary: `${errorRate.toFixed(2)}% server-error rate over ${signals.apiRequests24h} requests.`,
    });
  } else if (errorRate <= 5) {
    score += 20;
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
    score += 8;
    components.push({
      name: "API response time",
      status: "no-data",
      summary: "No stored API response-time sample is available.",
    });
  } else if (latency <= 500) {
    score += 20;
    components.push({
      name: "API response time",
      status: "healthy",
      summary: `${Math.round(latency)} ms average over the last 24 hours.`,
    });
  } else if (latency <= 1200) {
    score += 12;
    components.push({
      name: "API response time",
      status: "attention",
      summary: `${Math.round(latency)} ms average over the last 24 hours.`,
    });
  } else {
    score += 5;
    components.push({
      name: "API response time",
      status: "critical",
      summary: `${Math.round(latency)} ms average over the last 24 hours.`,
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

  const boundedScore = Math.max(0, Math.min(100, score));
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

export function validateAdminQuestion(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const question = input.trim();
  if (question.length < 2 || question.length > 500) return null;
  return question;
}
