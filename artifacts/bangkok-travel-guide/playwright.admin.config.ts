import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// Replit's Nix environment stores Chromium's GBM runtime in /nix/store without
// exporting it globally. Expose that library to Playwright's browser process.
if (process.platform === "linux") {
  const nixStore = "/nix/store";
  if (existsSync(nixStore)) {
    const gbmPackage = readdirSync(nixStore).find((entry) =>
      entry.includes("-mesa-libgbm-"),
    );
    if (gbmPackage) {
      const gbmLibraryPath = path.join(nixStore, gbmPackage, "lib");
      const existingPaths = (process.env.LD_LIBRARY_PATH ?? "").split(":").filter(Boolean);
      if (!existingPaths.includes(gbmLibraryPath)) {
        process.env.LD_LIBRARY_PATH = [gbmLibraryPath, ...existingPaths].join(":");
      }
    }
  }
}

const stagingUrl = new URL(
  process.env.STAGING_BASE_URL ?? "https://bangkok-explorer-1.replit.app/admin",
);

if (
  stagingUrl.protocol !== "https:" ||
  stagingUrl.hostname !== "bangkok-explorer-1.replit.app"
) {
  throw new Error(
    "Admin browser tests are locked to the Bangkok Explorer staging deployment.",
  );
}

export default defineConfig({
  testDir: "./e2e",
  testMatch: "admin-smoke.spec.ts",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [
    ["list"],
    [
      "html",
      {
        outputFolder: "../../generated-artifacts/admin-e2e-report",
        open: "never",
      },
    ],
  ],
  outputDir: "../../generated-artifacts/admin-e2e-results",
  use: {
    baseURL: stagingUrl.origin,
    browserName: "chromium",
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },
});
