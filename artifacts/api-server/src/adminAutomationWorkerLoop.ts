import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import { logger } from "./lib/logger";

const DEFAULT_INTERVAL_MS = 60 * 60 * 1000;
const rawInterval = process.env.ADMIN_AUTOMATION_WORKER_INTERVAL_MS;
const intervalMs = rawInterval === undefined ? DEFAULT_INTERVAL_MS : Number(rawInterval);

if (!Number.isSafeInteger(intervalMs) || intervalMs < 60_000) {
  throw new Error("ADMIN_AUTOMATION_WORKER_INTERVAL_MS must be an integer of at least 60000.");
}

const workerPath = fileURLToPath(new URL("./adminAutomationWorker.mjs", import.meta.url));
let stopping = false;
let workerProcess: ChildProcess | undefined;
let wakeDelay: (() => void) | undefined;

function stop(signal: NodeJS.Signals): void {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, "Scheduled admin automation loop is stopping");
  workerProcess?.kill("SIGTERM");
  wakeDelay?.();
}

process.once("SIGINT", () => stop("SIGINT"));
process.once("SIGTERM", () => stop("SIGTERM"));

function runWorkerOnce(): Promise<void> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--enable-source-maps", workerPath], {
      env: process.env,
      stdio: "inherit",
    });
    workerProcess = child;

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (workerProcess === child) workerProcess = undefined;
      resolve();
    };

    child.once("error", (error) => {
      logger.error({ err: error }, "Scheduled admin automation worker could not be launched");
      finish();
    });
    child.once("close", (code, signal) => {
      if (code !== 0 && !stopping) {
        logger.error({ code, signal }, "Scheduled admin automation worker exited unsuccessfully");
      }
      finish();
    });
  });
}

function waitForNextRun(): Promise<void> {
  return new Promise((resolve) => {
    let timer: NodeJS.Timeout;
    const finish = () => {
      if (wakeDelay === wake) wakeDelay = undefined;
      resolve();
    };
    const wake = () => {
      clearTimeout(timer);
      finish();
    };
    timer = setTimeout(finish, intervalMs);
    wakeDelay = wake;
  });
}

async function main(): Promise<void> {
  logger.info({ intervalMs }, "Scheduled admin automation loop started");
  while (!stopping) {
    await runWorkerOnce();
    if (!stopping) await waitForNextRun();
  }
}

void main().catch((error: unknown) => {
  logger.fatal({ err: error }, "Scheduled admin automation loop failed");
  process.exitCode = 1;
});
