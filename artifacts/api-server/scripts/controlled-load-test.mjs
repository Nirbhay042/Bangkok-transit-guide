import { performance } from "node:perf_hooks";

const durationMs = 5_000;
const requestIntervalMs = 500;
const timeoutMs = 5_000;
const concurrencyStages = [1, 3, 5];
const targets = [
  { name: "API health", origin: "http://127.0.0.1:8080", path: "/api/healthz" },
  { name: "Database-backed reviews summary", origin: "http://127.0.0.1:8080", path: "/api/reviews/summary" },
  { name: "Metro guide page", origin: "http://127.0.0.1:25833", path: "/guide/metro" },
];

function assertLocalOrigin(value) {
  const url = new URL(value);
  const safeHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
  if (url.protocol !== "http:" || !safeHosts.has(url.hostname)) {
    throw new Error(`Refusing non-local target: ${value}. This test only permits loopback HTTP.`);
  }
  return url.origin;
}

for (const target of targets) {
  target.origin = assertLocalOrigin(target.origin);
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

async function probe(target) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const response = await fetch(`${target.origin}${target.path}`, {
      method: "GET",
      headers: { Accept: "application/json,text/html;q=0.9,*/*;q=0.8" },
      signal: controller.signal,
    });
    await response.arrayBuffer();
    return {
      status: response.status,
      elapsedMs: performance.now() - started,
      error: response.ok ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      status: 0,
      elapsedMs: performance.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function runStage(target, concurrency) {
  const samples = [];
  const endAt = performance.now() + durationMs;

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (performance.now() < endAt) {
        samples.push(await probe(target));
        const remaining = endAt - performance.now();
        if (remaining > 0) {
          await new Promise((resolve) =>
            setTimeout(resolve, Math.min(requestIntervalMs, remaining)),
          );
        }
      }
    }),
  );

  const latencies = samples.map((sample) => sample.elapsedMs).sort((a, b) => a - b);
  const errors = samples.filter((sample) => sample.error);
  const statusCounts = Object.fromEntries(
    [...new Set(samples.map((sample) => sample.status))]
      .sort((a, b) => a - b)
      .map((status) => [String(status), samples.filter((sample) => sample.status === status).length]),
  );

  return {
    endpoint: `${target.origin}${target.path}`,
    concurrency,
    durationSeconds: durationMs / 1000,
    requests: samples.length,
    requestsPerSecond: Number((samples.length / (durationMs / 1000)).toFixed(2)),
    errors: errors.length,
    statusCounts,
    latencyMs: {
      min: latencies.length ? Number(latencies[0].toFixed(1)) : null,
      median: percentile(latencies, 0.5) === null ? null : Number(percentile(latencies, 0.5).toFixed(1)),
      p95: percentile(latencies, 0.95) === null ? null : Number(percentile(latencies, 0.95).toFixed(1)),
      max: latencies.length ? Number(latencies.at(-1).toFixed(1)) : null,
    },
    errorSamples: errors.slice(0, 3).map((sample) => sample.error),
  };
}

console.log("Safe local smoke/load test — GET-only, loopback targets, max 5 workers, 2 requests/sec per worker.");
console.log("This is a small baseline check, not a production capacity certification.");

for (const target of targets) {
  const warmup = await probe(target);
  if (warmup.error) {
    console.error(`Warm-up failed for ${target.name}: ${warmup.error}`);
    process.exitCode = 1;
    continue;
  }

  console.log(`\n${target.name}`);
  for (const concurrency of concurrencyStages) {
    const result = await runStage(target, concurrency);
    console.log(JSON.stringify(result));
    if (result.errors > 0) process.exitCode = 1;
  }
}
