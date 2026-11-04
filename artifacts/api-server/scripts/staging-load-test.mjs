import { performance } from "node:perf_hooks";

const productionHost = "bangkoktransitguide.replit.app";
const stagingUrlValue = process.env.STAGING_BASE_URL;
const confirmation = process.env.STAGING_LOAD_TEST_CONFIRM;
const confirmationPhrase = "I_OWN_THIS_STAGING_DEPLOYMENT";
const durationMs = 10_000;
const requestIntervalMs = 1_000;
const timeoutMs = 10_000;
const concurrencyStages = [10, 25, 50];
const paths = [
  { name: "API health", path: "/api/healthz" },
  { name: "Database-backed reviews summary", path: "/api/reviews/summary" },
  { name: "Metro guide page", path: "/guide/metro" },
];

if (!stagingUrlValue) {
  throw new Error(
    "Set STAGING_BASE_URL to a separate staging deployment ending in -staging.replit.app.",
  );
}
if (confirmation !== confirmationPhrase) {
  throw new Error(
    `Set STAGING_LOAD_TEST_CONFIRM=${confirmationPhrase} only after confirming this is your isolated staging deployment.`,
  );
}

const stagingUrl = new URL(stagingUrlValue);
const stagingHost = stagingUrl.hostname.toLowerCase();
if (
  stagingUrl.protocol !== "https:" ||
  stagingUrl.username ||
  stagingUrl.password ||
  stagingUrl.search ||
  stagingUrl.hash ||
  stagingHost === productionHost ||
  !stagingHost.endsWith(".replit.app") ||
  !stagingHost.includes("staging")
) {
  throw new Error(
    "Refusing target. Use an HTTPS staging-only Replit deployment whose hostname contains 'staging'; production and other hosts are blocked.",
  );
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

async function request(path) {
  const url = new URL(path, stagingUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const response = await fetch(url, {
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

async function runStage(path, concurrency) {
  const samples = [];
  const endAt = performance.now() + durationMs;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (performance.now() < endAt) {
        samples.push(await request(path));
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
  const result = {
    path,
    concurrency,
    durationSeconds: durationMs / 1000,
    requests: samples.length,
    requestsPerSecond: Number((samples.length / (durationMs / 1000)).toFixed(2)),
    errors: errors.length,
    statusCounts: Object.fromEntries(
      [...new Set(samples.map((sample) => sample.status))]
        .sort((a, b) => a - b)
        .map((status) => [
          String(status),
          samples.filter((sample) => sample.status === status).length,
        ]),
    ),
    latencyMs: {
      min: latencies.length ? Number(latencies[0].toFixed(1)) : null,
      median: percentile(latencies, 0.5) === null ? null : Number(percentile(latencies, 0.5).toFixed(1)),
      p95: percentile(latencies, 0.95) === null ? null : Number(percentile(latencies, 0.95).toFixed(1)),
      max: latencies.length ? Number(latencies.at(-1).toFixed(1)) : null,
    },
    errorSamples: errors.slice(0, 3).map((sample) => sample.error),
  };
  console.log(JSON.stringify(result));
  return result;
}

console.log(`Read-only staging benchmark target: https://${stagingHost}`);
console.log(
  "Three GET endpoints, 10/25/50 workers, 10 seconds per stage, at most one request per worker per second. Production host is blocked.",
);
console.log("This is a bounded benchmark, not a 10k-user capacity guarantee.");

let failed = false;
for (const target of paths) {
  const warmup = await request(target.path);
  if (warmup.error) {
    console.error(`Warm-up failed for ${target.name}: ${warmup.error}`);
    failed = true;
    continue;
  }

  console.log(`\n${target.name}`);
  for (const concurrency of concurrencyStages) {
    const result = await runStage(target.path, concurrency);
    if (result.errors > 0) failed = true;
  }
}

if (failed) process.exitCode = 1;
