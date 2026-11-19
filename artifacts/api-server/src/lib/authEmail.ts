import { ReplitConnectors } from "@replit/connectors-sdk";

const connectors = new ReplitConnectors();

export async function sendAuthCodeEmail(
  to: string,
  code: string,
  purpose: "verify_email" | "reset_password",
): Promise<void> {
  const from = process.env.AUTH_EMAIL_FROM?.trim();
  if (!from) {
    throw new Error("AUTH_EMAIL_FROM must be set to a verified sender address.");
  }

  const isReset = purpose === "reset_password";
  const heading = isReset ? "Reset your password" : "Verify your email";
  const explanation = isReset
    ? "Enter this code to reset your Bangkok Transit Guide password."
    : "Enter this code to verify your Bangkok Transit Guide email address.";
  const response = await connectors.proxy("resend", "/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      subject: isReset ? "Your password reset code" : "Your email verification code",
      text: `${heading}\n\n${explanation}\n\n${code}\n\nThis code expires in ${isReset ? "15" : "10"} minutes. If you did not request it, you can ignore this email.`,
      html: `<!doctype html><html><body style="margin:0;background:#f7f4fc;font-family:Arial,sans-serif;color:#17151d"><main style="max-width:520px;margin:32px auto;padding:32px;background:#fff;border:1px solid #e2ddef;border-radius:18px"><p style="margin:0 0 8px;color:#7045dc;font-weight:700">BANGKOK TRANSIT GUIDE</p><h1 style="font-size:24px">${heading}</h1><p>${explanation}</p><p style="margin:24px 0;padding:16px;background:#fbfaff;border:1px solid #e2ddef;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in ${isReset ? "15" : "10"} minutes. If you did not request it, you can ignore this email.</p></main></body></html>`,
    }),
  });

  if (!response.ok) {
    throw new Error("The transactional email provider rejected the message.");
  }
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

export async function sendAuthActionEmail(
  to: string,
  link: string,
  purpose: "verify_email" | "reset_password",
): Promise<void> {
  const from = process.env.AUTH_EMAIL_FROM?.trim();
  if (!from) throw new Error("AUTH_EMAIL_FROM must be set to a verified sender address.");

  const isReset = purpose === "reset_password";
  const heading = isReset ? "Reset your password" : "Verify your email";
  const explanation = isReset
    ? "Use the secure link below to choose a new password for your Bangkok Transit Guide account."
    : "Confirm your email address to finish setting up your Bangkok Transit Guide account.";
  const safeLink = escapeHtml(link);
  const response = await connectors.proxy("resend", "/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      subject: isReset ? "Reset your Bangkok Transit Guide password" : "Verify your Bangkok Transit Guide email",
      text: `${heading}\n\n${explanation}\n\n${link}\n\nIf you did not request this, you can ignore this email.`,
      html: `<!doctype html><html><body style="margin:0;background:#f4f7fb;font-family:Arial,sans-serif;color:#17243a"><main style="max-width:520px;margin:32px auto;padding:32px;background:#fff;border:1px solid #dce4ef;border-radius:18px"><p style="margin:0 0 8px;color:#1d4ed8;font-weight:700">BANGKOK TRANSIT GUIDE</p><h1 style="font-size:24px">${heading}</h1><p style="line-height:1.6">${explanation}</p><p style="margin:28px 0"><a href="${safeLink}" style="display:inline-block;padding:14px 22px;background:#1d4ed8;color:#fff;text-decoration:none;border-radius:10px;font-weight:700">${isReset ? "Reset password" : "Verify email"}</a></p><p style="color:#66738a;font-size:13px">If you did not request this, you can ignore this email.</p></main></body></html>`,
    }),
  });
  if (!response.ok) throw new Error("Resend did not accept the authentication email.");
}
