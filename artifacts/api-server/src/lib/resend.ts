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
  readonly providerMessage: string;

  constructor(status: number, providerCode: string, providerMessage: string) {
    super(`Resend rejected the email request (HTTP ${status}, ${providerCode}): ${providerMessage}`);
    this.name = "ResendDeliveryError";
    this.status = status;
    this.providerCode = providerCode;
    this.providerMessage = providerMessage;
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
    const rawMessage = typeof body?.message === "string" ? body.message : "";
    const providerMessage = rawMessage
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
      .replace(/\bre_[A-Za-z0-9_-]+\b/g, "[api-key]")
      .replace(/\b(api[_ -]?key|authorization)\s*[:=]\s*\S+/gi, "$1=[redacted]")
      .slice(0, 180) || "no safe provider detail";
    throw new ResendDeliveryError(response.status, providerCode, providerMessage);
  }

  return await response.json().catch(() => ({})) as { id?: string };
}
