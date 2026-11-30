import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as flush } from "node:timers/promises";
import { createSnapshot, mapConcurrent, withRateLimitRetry } from "../src/lib/asyncReads.ts";
import { createPublicNameCache } from "../src/lib/publicNameCache.ts";

test("reporting snapshots coalesce concurrent endpoints, expire, and retry failures", async () => {
  let now = 0;
  let calls = 0;
  let fail = false;
  const snapshot = createSnapshot(async () => {
    calls++;
    if (fail) throw new Error("provider unavailable");
    return ["user"];
  }, 60, () => now);
  const results = await Promise.all(Array.from({ length: 12 }, () => snapshot.get()));
  assert.equal(calls, 1);
  assert.deepEqual(results[0], ["user"]);
  now = 59;
  await snapshot.get();
  assert.equal(calls, 1);
  now = 60;
  fail = true;
  await assert.rejects(snapshot.get(), /provider unavailable/);
  fail = false;
  await snapshot.get();
  assert.equal(calls, 3);
  snapshot.invalidate();
  await snapshot.get();
  assert.equal(calls, 4);
});

test("invalidation during refresh cannot repopulate an outdated snapshot", async () => {
  const releases = [];
  const snapshot = createSnapshot(() => new Promise((resolve) => releases.push(resolve)), 1000);
  const old = snapshot.get();
  await flush();
  snapshot.invalidate();
  const fresh = snapshot.get();
  await flush();
  releases[1]("fresh");
  assert.equal(await fresh, "fresh");
  releases[0]("old");
  await old;
  assert.equal(await snapshot.get(), "fresh");
});

test("offset page fetches stay bounded and preserve page order", async () => {
  let active = 0;
  let peak = 0;
  const result = await mapConcurrent([0, 1, 2, 3, 4, 5, 6, 7], 4, async (index) => {
    peak = Math.max(peak, ++active);
    await flush();
    active--;
    return index * 500;
  });
  assert.equal(peak, 4);
  assert.deepEqual(result, [0, 500, 1000, 1500, 2000, 2500, 3000, 3500]);
  assert.deepEqual(await mapConcurrent([], 4, async () => {}), []);
});

test("page failures propagate and rate-limit retries back off with a limit", async () => {
  await assert.rejects(mapConcurrent([0, 1, 2], 2, async () => { throw new Error("page failed"); }), /page failed/);
  let attempts = 0;
  const delays = [];
  const load = async () => {
    if (++attempts < 3) throw { status: 429, retryAfter: 2 };
    return "ok";
  };
  assert.equal(await withRateLimitRetry(load, async (ms) => { delays.push(ms); }), "ok");
  assert.deepEqual(delays, [2000, 2000]);
  attempts = 0;
  await assert.rejects(withRateLimitRetry(async () => {
    attempts++;
    throw { status: 429 };
  }, async () => {}));
  assert.equal(attempts, 3);
});

test("cold gallery names return immediately and coalesce duplicate authors across requests", async () => {
  let calls = 0;
  let release;
  const getName = createPublicNameCache(async (ids) => {
    calls++;
    assert.deepEqual(ids, ["author"]);
    return new Promise((resolve) => { release = resolve; });
  });
  assert.deepEqual(Array.from({ length: 48 }, () => getName("author", "Local name")), Array(48).fill("Local name"));
  await flush();
  assert.equal(calls, 1);
  release(new Map([["author", "public-handle"]]));
  await flush();
  assert.equal(getName("author", "Local name"), "public-handle");
});

test("public name enrichment bounds provider concurrency and caches missing/failed names", async () => {
  let now = 0;
  let calls = 0;
  let active = 0;
  let peak = 0;
  const getName = createPublicNameCache(async ([id]) => {
    calls++;
    peak = Math.max(peak, ++active);
    await flush();
    active--;
    if (id === "bad") throw new Error("unavailable");
    return new Map();
  }, { concurrency: 3, batchSize: 1, maxEntries: 10, now: () => now });
  for (const id of ["bad", "empty", "third", "fourth"]) assert.equal(getName(id), "Bangkok traveler");
  for (let i = 0; i < 5; i++) await flush();
  assert.equal(peak, 3);
  assert.equal(calls, 4);
  assert.equal(getName("bad", "local@example.test"), "local");
  assert.equal(getName("empty", "Public display name"), "Public display name");
  assert.equal(calls, 4);
  now = 60_001;
  getName("bad");
  await flush();
  assert.equal(calls, 5);
});

test("unique authors from concurrent gallery pages share one batched read", async () => {
  const batches = [];
  const getName = createPublicNameCache(async (ids) => {
    batches.push(ids);
    return new Map(ids.map((id) => [id, `handle-${id}`]));
  });
  for (let page = 0; page < 3; page++) {
    for (let i = 0; i < 48; i++) getName(`author-${i}`);
  }
  await flush();
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 48);
  assert.equal(getName("author-1"), "handle-author-1");
});
