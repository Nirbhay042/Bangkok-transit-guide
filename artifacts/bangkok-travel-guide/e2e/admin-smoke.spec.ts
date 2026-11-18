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
  const authResponses: string[] = [];
  page.on("response", async (response) => {
    const url = new URL(response.url());
    if (
      url.origin === stagingOrigin &&
      (url.pathname.includes("/__clerk/") || url.pathname.startsWith("/api/admin/access"))
    ) {
      let errorCodes: string[] = [];
      if (url.pathname.endsWith("/client/sign_ins") && response.status() >= 400) {
        const body = await response.json().catch(() => ({})) as {
          errors?: Array<{ code?: unknown }>;
        };
        errorCodes = (body.errors ?? [])
          .map((error) => error.code)
          .filter((code): code is string => typeof code === "string")
          .slice(0, 5);
      }
      authResponses.push(
        `${response.request().method()} ${url.pathname} ${response.status()}${errorCodes.length ? ` [${errorCodes.join(", ")}]` : ""}`,
      );
    }
  });
  await page.goto("/admin", { waitUntil: "domcontentloaded" });

  if (new URL(page.url()).hostname !== stagingUrl.hostname) {
    throw new Error(
      "The private staging deployment redirected to Replit access control. Browser tests need the staging app sign-in page to be directly accessible.",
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

  await page.waitForURL(
    (url) => !url.pathname.replace(/\/$/, "").endsWith("/sign-in"),
    { timeout: 30_000 },
  ).catch(() => undefined);
  if (new URL(page.url()).pathname.replace(/\/$/, "").endsWith("/sign-in")) {
    const redact = (value: string) =>
      value
        .split(email).join("[staging admin email]")
        .split(password).join("[redacted]")
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]");
    const headings = (await page.locator("h1, h2, h3").allInnerTexts())
      .map(redact)
      .slice(0, 5);
    const alerts = (await page.getByRole("alert").allInnerTexts())
      .map(redact)
      .slice(0, 5);
    const buttons = (await page.locator("form button").allInnerTexts())
      .map(redact)
      .slice(0, 10);
    const inputTypes = await page.locator("form input").evaluateAll((inputs) =>
      inputs.map((input) => {
        const element = input as HTMLInputElement;
        return `${element.name || element.id || "unnamed"}:${element.type}`;
      }),
    );
    const visibleStatus = (await page.locator("body").innerText())
      .split(/\r?\n/)
      .map((line) => redact(line.trim()))
      .filter((line) => /error|incorrect|invalid|verify|verification|code|password|sign in|check your|try again/i.test(line))
      .slice(0, 8);
    throw new Error(
      `Staging sign-in stayed on the sign-in page. Headings: ${headings.join(" | ") || "none"}. Messages: ${alerts.join(" | ") || "none"}. Buttons: ${buttons.join(" | ") || "none"}. Input types: ${inputTypes.join(", ") || "none"}. Status: ${visibleStatus.join(" | ") || "none"}. Auth requests: ${authResponses.join(" | ") || "none"}. The test account may need password sign-in or another verification step.`,
    );
  }

  await expect(
    page,
    "The staging test-admin sign-in must finish successfully; verify the account supports password sign-in",
  ).not.toHaveURL(/\/sign-in\/?(?:\?|$)/, { timeout: 60_000 });
  if (!new URL(page.url()).pathname.replace(/\/$/, "").endsWith("/admin")) {
    await page.goto("/admin", { waitUntil: "domcontentloaded" });
  }
  await expect(
    adminNavigation,
    "The staging account must have administrator access",
  ).toBeVisible({ timeout: 60_000 });
}

test("all Admin tabs load from the staging site", async ({ page }) => {
  const adminEmail = requiredSecret("STAGING_ADMIN_EMAIL");
  const adminPassword = requiredSecret("STAGING_ADMIN_PASSWORD");
  const responses: ApiResponse[] = [];
  const pageErrors: string[] = [];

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
