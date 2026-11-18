import { expect, test, type Page } from "@playwright/test";

const stagingUrl = new URL(
  process.env.STAGING_BASE_URL ?? "https://bangkok-explorer-1.replit.app/admin",
);
const stagingOrigin = stagingUrl.origin;

const tabs = [
  { label: "Overview", endpoint: "/api/admin/overview" },
  { label: "Analytics", endpoint: "/api/admin/analytics" },
  { label: "AI assistant", endpoint: "/api/admin/intelligence/health" },
  { label: "Users", endpoint: "/api/admin/users" },
  { label: "Content & site", endpoint: "/api/admin/content" },
  { label: "Notifications", endpoint: "/api/admin/notifications" },
  { label: "Monitoring", endpoint: "/api/admin/monitoring" },
  { label: "Errors & alerts", endpoint: "/api/admin/errors" },
  { label: "Admin activity", endpoint: "/api/admin/audit" },
  { label: "Feedback", endpoint: "/api/admin/feedback" },
] as const;

type ApiResponse = { path: string; status: number };

function requiredSecret(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing Replit Secret: ${name}`);
  return value;
}

async function signInAsStagingAdmin(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await page.goto("/admin", { waitUntil: "domcontentloaded" });

  if (new URL(page.url()).hostname !== stagingUrl.hostname) {
    throw new Error(
      "The private staging deployment redirected to Replit access control. Check STAGING_REPLIT_ACCESS_TOKEN.",
    );
  }

  const adminNavigation = page.getByRole("navigation", {
    name: "Admin sections",
  });
  if (await adminNavigation.isVisible().catch(() => false)) return;

  await page.goto(`/sign-in?redirect_url=${encodeURIComponent("/admin")}`, {
    waitUntil: "domcontentloaded",
  });
  if (new URL(page.url()).hostname !== stagingUrl.hostname) {
    throw new Error(
      "The staging sign-in page redirected outside the staging app. Check the Replit access token and sign-in configuration.",
    );
  }

  const identifier = page.locator(
    'input[name="identifier"], input[type="email"]',
  ).first();
  await expect(identifier, "Clerk email sign-in field should be visible").toBeVisible();
  await identifier.fill(email);

  const passwordField = page.locator('input[name="password"], input[type="password"]').first();
  if (!(await passwordField.isVisible().catch(() => false))) {
    const identifierForm = page.locator("form").filter({ has: identifier }).first();
    await identifierForm.getByRole("button").last().click();
  }

  await expect(
    passwordField,
    "Use a verified staging test-admin account with email/password sign-in enabled",
  ).toBeVisible();
  await passwordField.fill(password);
  const passwordForm = page.locator("form").filter({ has: passwordField }).first();
  await passwordForm.getByRole("button").last().click();

  await page.goto("/admin", { waitUntil: "domcontentloaded" });
  await expect(
    adminNavigation,
    "The staging account must have administrator access",
  ).toBeVisible({ timeout: 60_000 });
}

test("all Admin tabs load from the private staging site", async ({ page }) => {
  const accessToken = requiredSecret("STAGING_REPLIT_ACCESS_TOKEN");
  const adminEmail = requiredSecret("STAGING_ADMIN_EMAIL");
  const adminPassword = requiredSecret("STAGING_ADMIN_PASSWORD");
  const responses: ApiResponse[] = [];
  const pageErrors: string[] = [];

  // The Replit access token is attached only to requests for the staging host.
  await page.route(`${stagingOrigin}/**`, async (route) => {
    const headers = {
      ...route.request().headers(),
      authorization: `Bearer ${accessToken}`,
    };
    await route.continue({ headers });
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.origin === stagingOrigin && url.pathname.startsWith("/api/admin/")) {
      responses.push({ path: url.pathname, status: response.status() });
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await signInAsStagingAdmin(page, adminEmail, adminPassword);

  const navigation = page.getByRole("navigation", { name: "Admin sections" });
  for (const tab of tabs) {
    await navigation.getByRole("button", { name: tab.label, exact: true }).click();
    await expect
      .poll(
        () => responses.some((response) => response.path === tab.endpoint),
        { message: `${tab.label} should request its real Admin data` },
      )
      .toBe(true);
    await expect(
      page.getByText("Something went wrong.", { exact: true }),
      `${tab.label} should not show the generic load-failure panel`,
    ).toHaveCount(0);
  }

  const failedResponses = responses.filter((response) => response.status >= 400);
  expect(failedResponses, "Admin API responses should succeed").toEqual([]);
  expect(pageErrors, "The browser should not report uncaught page errors").toEqual([]);
});
