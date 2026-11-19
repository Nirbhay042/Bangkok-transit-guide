export type ResendEmailInput = {
  from: string;
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
};

export class ResendDeliveryError extends Error {
  readonly status: number;
  readonly providerCode: string;

  constructor(status: number, providerCode: string) {
    super(`Resend rejected the email request (HTTP ${status}, ${providerCode}).`);
    this.name = "ResendDeliveryError";
    this.status = status;
    this.providerCode = providerCode;
  }
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendResendEmail(
  email: ResendEmailInput,
  idempotencyKey?: string,
  fetcher: typeof fetch = fetch,
): Promise<{ id?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY must be configured for this project.");
  }

  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify(email),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null) as Record<string, unknown> | null;
    const rawCode = [body?.name, body?.type, body?.code]
      .find((value): value is string => typeof value === "string");
    const providerCode = rawCode?.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60) || "unknown";
    throw new ResendDeliveryError(response.status, providerCode);
  }

  return await response.json().catch(() => ({})) as { id?: string };
}
