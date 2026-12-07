import assert from "node:assert/strict";
import test from "node:test";
import {
  assessAdminHealth,
  calculateTrafficForecast,
  compareMetricPeriods,
  containsSensitiveAdminQuestionContent,
  DEFAULT_ADMIN_ALERT_THRESHOLDS,
  evaluateAdminThresholds,
  sanitizePublicSeoReviewText,
  validateAdminQuestion,
} from "../src/lib/adminIntelligence.ts";
import { retrieveAdminAssistantKnowledge } from "../src/lib/adminAssistantKnowledge.ts";

test("assistant knowledge retrieval returns the relevant Admin procedure", () => {
  const sections = retrieveAdminAssistantKnowledge("How do I suspend a user account?");
  const users = sections.find((section) => section.reference.includes("Admin > Users"));
  assert.ok(users);
  assert.match(users.content, /Suspend blocks sign-in/);
  assert.ok(sections.some((section) => section.title === "Admin sections and what they control"));
});

test("assistant knowledge retrieval explains monitoring and its limits", () => {
  const sections = retrieveAdminAssistantKnowledge("Why is the API slow and how do I inspect errors?");
  const monitoring = sections.find((section) => section.title === "Monitoring and error incidents");
  assert.ok(monitoring);
  assert.match(monitoring.content, /Replit deployment logs/);
  assert.match(monitoring.content, /not proof of an attack/);
});

test("assistant knowledge always states what it cannot inspect", () => {
  const sections = retrieveAdminAssistantKnowledge("Tell me about trips");
  assert.ok(sections.some((section) => section.title === "Assistant data and access limits"));
});

test("admin health assessment scores a clean sampled system as healthy", () => {
  const result = assessAdminHealth({
    databaseAvailable: true,
    databaseProbeMs: 18,
    apiRequests24h: 1000,
    apiErrors24h: 2,
    averageApiMs24h: 210,
    openIncidents: 0,
    webVitals: { lcpP75: 2200, inpP75: 140, clsP75: 0.05 },
  });
  assert.equal(result.score, 100);
  assert.equal(result.status, "healthy");
});

test("admin health assessment marks missing samples instead of treating them as proof of health", () => {
  const result = assessAdminHealth({
    databaseAvailable: true,
    databaseProbeMs: 30,
    apiRequests24h: 0,
    apiErrors24h: 0,
    averageApiMs24h: null,
    openIncidents: 0,
    webVitals: { lcpP75: null, inpP75: null, clsP75: null },
  });
  assert.equal(result.status, "attention");
  assert.equal(Number.isInteger(result.score), true);
  assert.ok(result.score >= 0 && result.score <= 100);
  assert.equal(result.components.find((item) => item.name === "API reliability")?.status, "no-data");
  assert.equal(result.components.find((item) => item.name === "API response time")?.status, "no-data");
  assert.ok(result.limitations.length > 0);
});

test("admin health assessment flags database failure, elevated errors, and incidents", () => {
  const result = assessAdminHealth({
    databaseAvailable: false,
    databaseProbeMs: null,
    apiRequests24h: 100,
    apiErrors24h: 20,
    averageApiMs24h: 2400,
    openIncidents: 4,
    webVitals: { lcpP75: 4000, inpP75: 500, clsP75: 0.4 },
  });
  assert.equal(result.status, "critical");
  assert.ok(result.score < 60);
});

test("page-view trend estimate requires at least 14 active days", () => {
  const result = calculateTrafficForecast([1, 2, 3, 0, 4, 0, 2]);
  assert.equal(result.available, false);
  assert.equal(result.projectedPageViewsNext7Days, null);
  assert.equal(result.confidence, "insufficient-data");
});

test("page-view trend estimate returns a bounded low-or-medium confidence trend", () => {
  const result = calculateTrafficForecast(Array.from({ length: 30 }, (_, index) => 20 + index));
  assert.equal(result.available, true);
  assert.ok((result.projectedPageViewsNext7Days ?? 0) > result.previous7DayPageViews);
  assert.equal(result.direction, "increasing");
  assert.ok(["low", "medium"].includes(result.confidence));
  assert.match(result.reason, /Not a seasonal or guaranteed prediction/);
});

test("period comparison flags large volume changes but avoids guesses with small baselines", () => {
  assert.equal(compareMetricPeriods(80, 20, 20).status, "spike");
  assert.equal(compareMetricPeriods(5, 40, 20).status, "drop");
  assert.equal(compareMetricPeriods(80, 3, 20).status, "insufficient-data");
});

test("threshold rules are disabled by default and evaluate only when explicitly enabled", () => {
  const input = {
    settings: { ...DEFAULT_ADMIN_ALERT_THRESHOLDS, enabled: true, apiErrorRatePercent: 2, averageApiLatencyMs: 1000, trafficSpikeMultiplier: 2, rateLimitedRequests: 50 },
    apiRequests24h: 100,
    apiErrors24h: 5,
    averageApiMs24h: 1200,
    pageViewsToday: 100,
    pageViewsPreviousDay: 30,
    rateLimitedRequests24h: 60,
  };
  const active = evaluateAdminThresholds(input);
  assert.ok(active.every((alert) => alert.state === "triggered"));
  assert.equal(active.find((alert) => alert.key === "page-view-spike")?.label, "Page-view increase");
  const disabled = evaluateAdminThresholds({ ...input, settings: DEFAULT_ADMIN_ALERT_THRESHOLDS });
  assert.ok(disabled.every((alert) => alert.state === "disabled"));
});

test("admin assistant questions are trimmed and length-bounded", () => {
  assert.equal(validateAdminQuestion("  visitors today?  "), "visitors today?");
  assert.equal(validateAdminQuestion(""), null);
  assert.equal(validateAdminQuestion("x".repeat(501)), null);
  assert.equal(validateAdminQuestion({ question: "users?" }), null);
  assert.equal(validateAdminQuestion("How many visits from test@example.com?"), null);
  assert.equal(validateAdminQuestion("API_KEY=AIza12345678901234567890123"), null);
  assert.equal(containsSensitiveAdminQuestionContent("Compare last week's traffic"), false);
});

test("SEO review text strips markup and contact-like values and stays bounded", () => {
  const result = sanitizePublicSeoReviewText(
    "Bangkok guide contact hello@example.com",
    `<p>Visit the old town. Call +66 1234 5678.</p>${"Long content ".repeat(500)}`,
  );
  assert.match(result, /\[contact removed\]/);
  assert.match(result, /\[number removed\]/);
  assert.doesNotMatch(result, /<p>/);
  assert.ok(result.length <= 4000);
});
