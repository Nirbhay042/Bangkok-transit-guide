import { createHmac } from "node:crypto";

export function legacyIdentityEmailHash(email: string, secret: string): string {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !secret) {
    throw new Error("A verified email and stable identity secret are required.");
  }
  return createHmac("sha256", secret)
    .update(normalized)
    .digest("hex");
}
