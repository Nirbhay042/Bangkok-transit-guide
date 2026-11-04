import { createHash } from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { adminAuditEventsTable } from "@workspace/db/schema/adminAuditEvents";
import { systemErrorEventsTable } from "@workspace/db/schema/systemErrorEvents";
import { logger } from "./logger";

const connectors = new ReplitConnectors();
const ALERT_COOLDOWN_MS = 15 * 60 * 1000;

export type ApiErrorEventInput = {
  method: string;
  route: string;
  statusCode: number;
  requestId?: string;
};

function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function isEmailAlertConfigured(): boolean {
  return process.env.NODE_ENV === "production"
    && Boolean(process.env.AUTH_EMAIL_FROM?.trim())
    && getAdminEmails().length > 0;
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

async function sendErrorAlert(event: {
  id: number;
  method: string;
  route: string;
  statusCode: number;
  occurrenceCount: number;
  requestId: string | null;
}): Promise<void> {
  const route = escapeHtml(event.route);
  const requestId = escapeHtml(event.requestId ?? "not available");
  const text = [
    "Bangkok Transit Guide detected a server error.",
    `Route: ${event.method} ${event.route}`,
    `HTTP status: ${event.statusCode}`,
    `Occurrences: ${event.occurrenceCount}`,
    `Request ID: ${event.requestId ?? "not available"}`,
  ].join("\n");
  const response = await connectors.proxy("resend", "/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": `admin-error-${event.id}`,
    },
    body: JSON.stringify({
      from: process.env.AUTH_EMAIL_FROM?.trim(),
      to: getAdminEmails(),
      subject: `[Bangkok Transit Guide] API error ${event.statusCode}`,
      text,
      html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#18223b"><main style="max-width:560px;margin:24px auto;padding:24px;border:1px solid #dbe3f1;border-radius:12px"><h1 style="font-size:20px">Server error detected</h1><p><strong>Route:</strong> ${event.method} ${route}</p><p><strong>HTTP status:</strong> ${event.statusCode}</p><p><strong>Occurrences:</strong> ${event.occurrenceCount}</p><p><strong>Request ID:</strong> ${requestId}</p><p>Review the incident in the admin console.</p></main></body></html>`,
    }),
  });
  if (!response.ok) throw new Error("Resend rejected the admin alert.");
}

export async function recordApiError(input: ApiErrorEventInput): Promise<void> {
  const method = input.method.slice(0, 12).toUpperCase();
  const route = input.route.slice(0, 240);
  const fingerprint = createHash("sha256")
    .update(`${method}:${route}:${input.statusCode}`)
    .digest("hex");
  const now = new Date();
  const configured = isEmailAlertConfigured();
  const event = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(systemErrorEventsTable)
      .values({
        fingerprint,
        method,
        route,
        statusCode: input.statusCode,
        requestId: input.requestId?.slice(0, 120) ?? null,
        lastAlertAt: configured ? now : null,
        alertStatus: configured ? "pending" : "off",
      })
      .onConflictDoNothing({ target: systemErrorEventsTable.fingerprint })
      .returning();
    if (inserted) return { row: inserted, shouldAlert: configured };

    const [existing] = await tx
      .select()
      .from(systemErrorEventsTable)
      .where(eq(systemErrorEventsTable.fingerprint, fingerprint))
      .limit(1)
      .for("update");
    const shouldAlert = configured && (
      !existing
      || !existing.lastAlertAt
      || Boolean(existing.resolvedAt)
      || now.getTime() - existing.lastAlertAt.getTime() >= ALERT_COOLDOWN_MS
    );

    if (!existing) return { row: undefined, shouldAlert: false };

    const [updated] = await tx
      .update(systemErrorEventsTable)
      .set({
        requestId: input.requestId?.slice(0, 120) ?? null,
        occurrenceCount: existing.occurrenceCount + 1,
        lastSeenAt: now,
        resolvedAt: null,
        resolvedByUserId: null,
        ...(shouldAlert ? { lastAlertAt: now, alertStatus: "pending" } : {}),
      })
      .where(eq(systemErrorEventsTable.id, existing.id))
      .returning();
    return { row: updated, shouldAlert };
  });

  if (!event.row || !event.shouldAlert) return;
  try {
    await sendErrorAlert(event.row);
    await db.update(systemErrorEventsTable)
      .set({ alertStatus: "sent" })
      .where(eq(systemErrorEventsTable.id, event.row.id));
  } catch (error) {
    logger.error({ err: error, errorEventId: event.row.id }, "Admin error alert could not be delivered");
    await db.update(systemErrorEventsTable)
      .set({ alertStatus: "failed" })
      .where(eq(systemErrorEventsTable.id, event.row.id))
      .catch(() => undefined);
  }
}

export async function writeAdminAuditEvent(
  actorUserId: string,
  action: string,
  subjectUserId?: string | null,
): Promise<void> {
  await db.insert(adminAuditEventsTable).values({
    actorUserId,
    action,
    subjectUserId: subjectUserId ?? null,
  });
}
