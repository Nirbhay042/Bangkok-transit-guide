import assert from "node:assert/strict";
import test from "node:test";
import { assessAdminHealth, validateAdminQuestion } from "../src/lib/adminIntelligence.ts";

test("admin health assessment scores a clean sampled system as healthy", () => {
  const result = assessAdminHealth({
    databaseAvailable: true,
    databaseProbeMs: 18,
    apiRequests24h: 1000,
    apiErrors24h: 2,
    averageApiMs24h: 210,
    openIncidents: 0,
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
  });
  assert.equal(result.status, "attention");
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
  });
  assert.equal(result.status, "critical");
  assert.ok(result.score < 60);
});

test("admin assistant questions are trimmed and length-bounded", () => {
  assert.equal(validateAdminQuestion("  visitors today?  "), "visitors today?");
  assert.equal(validateAdminQuestion(""), null);
  assert.equal(validateAdminQuestion("x".repeat(501)), null);
  assert.equal(validateAdminQuestion({ question: "users?" }), null);
});
