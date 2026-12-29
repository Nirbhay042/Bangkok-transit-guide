import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runRetentionSweep } from "../src/lib/retentionMaintenance.ts";

const cutoff = new Date("2026-08-01T00:00:00Z");
function mockPool({ locked = true, nextRunAt, failDelete = false, batches = [2] } = {}) {
  const queries = [];
  let released;
  const client = {
    async query(text, values) {
      queries.push({ text, values });
      if (text.includes("pg_try_advisory_lock")) return { rows: [{ acquired: locked }] };
      if (text.startsWith("SELECT value")) return { rows: nextRunAt ? [{ value: { nextRunAt } }] : [] };
      if (text.startsWith("DELETE")) {
        if (failDelete) throw new Error("delete failed");
        return { rows: [], rowCount: batches.shift() ?? 0 };
      }
      return { rows: [], rowCount: 0 };
    },
    release(broken) { released = broken; },
  };
  return { connect: async () => client, queries, get released() { return released; } };
}

test("maintenance uses bounded deletes, original cutoffs and a cross-instance completion checkpoint", async () => {
  const pool = mockPool({ batches: [500, 1, 0, 0, 0, 0] });
  const result = await runRetentionSweep(pool, cutoff, "2026-08-02", () => 100);
  assert.deepEqual(result, { ran: true, deleted: 501, complete: true, nextRunAt: 6 * 60 * 60_000 + 100 });
  const deletes = pool.queries.filter(({ text }) => text.startsWith("DELETE"));
  assert.equal(deletes.length, 7);
  assert.match(deletes[0].text, /LIMIT 500/);
  assert.match(deletes[3].text, /LIMIT 50/);
  assert.equal(deletes[0].values[0], cutoff);
  assert.equal(deletes.at(-1).values[0], "2026-08-02");
  assert.ok(pool.queries.some(({ text }) => text.startsWith("INSERT INTO site_settings")));
  assert.ok(pool.queries.some(({ text }) => text.includes("pg_advisory_unlock")));
  assert.equal(pool.released, false);
});

test("other instances or a fresh checkpoint skip cleanup", async () => {
  for (const options of [{ locked: false }, { nextRunAt: 1000 }]) {
    const pool = mockPool(options);
    const result = await runRetentionSweep(pool, cutoff, "2026-08-02", () => 100);
    assert.equal(result.ran, false);
    assert.equal(pool.queries.some(({ text }) => text.startsWith("DELETE")), false);
    if (options.nextRunAt) assert.equal(result.nextRunAt, options.nextRunAt);
    assert.equal(pool.released, false);
  }
});

test("failed sweeps release the lock without advancing the checkpoint, allowing retry", async () => {
  const pool = mockPool({ failDelete: true });
  await assert.rejects(runRetentionSweep(pool, cutoff, "2026-08-02", () => 100), /delete failed/);
  assert.equal(pool.queries.some(({ text }) => text.startsWith("INSERT")), false);
  assert.ok(pool.queries.some(({ text }) => text.includes("pg_advisory_unlock")));
  assert.equal(pool.released, false);
});

test("sweeps yield after their time budget without marking a backlog complete", async () => {
  let time = 0;
  const pool = mockPool();
  const result = await runRetentionSweep(pool, cutoff, "2026-08-02", () => { time += 20_000; return time; });
  assert.equal(result.complete, false);
  assert.equal(pool.queries.some(({ text }) => text.startsWith("INSERT")), false);
});

test("visitor and reporting routes never run retention cleanup", async () => {
  for (const route of ["analytics", "browserTelemetry", "adminAnalytics", "subscriptions"]) {
    const source = await readFile(new URL(`../src/routes/${route}.ts`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /pruneExpiredAnalytics|shouldCleanupOldMetroUsage|retentionCutoff/);
  }
});

test("background maintenance uses one-shot timers rather than minute polling", async () => {
  const retention = await readFile(new URL("../src/lib/siteAnalyticsRetention.ts", import.meta.url), "utf8");
  const r2 = await readFile(new URL("../src/lib/r2StorageMonitoring.ts", import.meta.url), "utf8");
  assert.match(retention, /result\.nextRunAt - Date\.now\(\)/);
  assert.doesNotMatch(retention, /setInterval/);
  assert.match(r2, /MAX_SETTINGS_REFRESH_DELAY_MS/);
  assert.doesNotMatch(r2, /setInterval\(\(\) => \{ void tick/);
});
