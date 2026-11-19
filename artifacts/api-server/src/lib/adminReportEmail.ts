import { createHash } from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";

const connectors = new ReplitConnectors();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function senderAddress(value: string): string {
  const match = value.match(/<([^<>]+)>$/);
  return (match?.[1] ?? value).trim();
}

export type AdminReportEmailConfig = {
  from: string;
  to: string[];
};

export function getAdminReportEmailConfig(
  env: NodeJS.ProcessEnv = process.env,
): AdminReportEmailConfig | null {
  const environment = env.APP_ENV?.trim() || (env.NODE_ENV === "production" ? "production" : "development");
  if (environment !== "production") return null;
  const from = env.AUTH_EMAIL_FROM?.trim() ?? "";
  const fromAddress = senderAddress(from);
  const configuredRecipients = [
    env.ADMIN_EMAILS ?? "",
    ...(env.AUTH_PROVIDER === "firebase" ? [env.FIREBASE_ADMIN_EMAILS ?? ""] : []),
  ].join(",")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const to = [...new Set(configuredRecipients)];
  if (
    !EMAIL_PATTERN.test(fromAddress)
    || to.length === 0
    || configuredRecipients.some((email) => !EMAIL_PATTERN.test(email))
  ) return null;
  return { from, to };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export function makeAdminReportEmail(
  frequency: "daily" | "weekly" | "monthly",
  summary: string,
): { subject: string; text: string; html: string } {
  const label = frequency === "monthly" ? "Monthly" : frequency === "weekly" ? "Weekly" : "Daily";
  const safeSummary = escapeHtml(summary);
  return {
    subject: `[Bangkok Transit Guide] ${label} admin report`,
    text: `${label} privacy-limited admin report\n\n${summary}\n\nThis email contains aggregate analytics only. Counts include only visitors who consented to anonymous analytics.`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#17243a"><main style="max-width:620px;margin:24px auto;padding:24px;border:1px solid #dce4ef;border-radius:14px"><h1 style="font-size:20px">${label} admin report</h1><p style="white-space:pre-wrap;line-height:1.6">${safeSummary}</p><p style="color:#66738a;font-size:12px">Privacy-limited aggregate analytics only. Counts include only visitors who consented to anonymous analytics.</p></main></body></html>`,
  };
}

export async function sendAdminReportEmail(input: {
  automationId: string;
  dedupeAnchor: string;
  frequency: "daily" | "weekly" | "monthly";
  summary: string;
}): Promise<void> {
  const config = getAdminReportEmailConfig();
  if (!config) {
    throw new Error("Scheduled report email requires a production sender and valid admin email allowlist.");
  }
  const email = makeAdminReportEmail(input.frequency, input.summary);
  const idempotencyKey = createHash("sha256")
    .update(`${input.automationId}:${input.dedupeAnchor}`)
    .digest("hex");
  const response = await connectors.proxy("resend", "/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": `admin-report-${idempotencyKey}`,
    },
    body: JSON.stringify({
      from: config.from,
      to: config.to,
      ...email,
    }),
  });
  if (!response.ok) {
    throw new Error("Resend did not accept the scheduled admin report.");
  }
}
