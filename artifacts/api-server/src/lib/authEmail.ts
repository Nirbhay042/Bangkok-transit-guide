import { sendResendEmail } from "./resend";

const SITE_URL = "https://bangkoktransitguide.com";
const LOGO_URL = `${SITE_URL}/bangkok-transit-guide-logo.png`;

function emailShell(content: string): string {
  return `<!doctype html><html lang="en"><body style="margin:0;padding:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#17243a"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f6fb;padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #dce5f0;border-radius:18px;overflow:hidden"><tr><td align="center" style="padding:28px 24px 20px;background:#ffffff"><a href="${SITE_URL}" style="display:inline-block;text-decoration:none"><img src="${LOGO_URL}" width="190" alt="Bangkok Transit Guide" style="display:block;width:190px;max-width:100%;height:auto;border:0"></a></td></tr><tr><td style="height:5px;background:#1d4ed8;font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="padding:28px 30px 32px">${content}</td></tr><tr><td align="center" style="padding:18px 24px;background:#f8faff;border-top:1px solid #e7edf5;color:#64748b;font-size:12px;line-height:1.6">Bangkok Transit Guide<br><a href="${SITE_URL}" style="color:#1d4ed8;text-decoration:none">bangkoktransitguide.com</a></td></tr></table></td></tr></table></body></html>`;
}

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
  const content = `<p style="margin:0 0 8px;color:#1d4ed8;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase">${isReset ? "Password reset" : "Email verification"}</p><h1 style="margin:0 0 14px;color:#173b64;font-size:25px;line-height:1.25">${heading}</h1><p style="margin:0 0 22px;color:#475569;font-size:16px;line-height:1.65">${explanation}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:18px 12px;background:#edf3ff;border:1px solid #d7e5fb;border-radius:12px;color:#173b64;font-size:34px;font-weight:700;letter-spacing:8px">${code}</td></tr></table><p style="margin:20px 0 0;color:#64748b;font-size:14px;line-height:1.6">This code expires in ${isReset ? "15" : "10"} minutes. If you did not request it, you can ignore this email.</p>`;
  await sendResendEmail({
    from,
    to,
    subject: isReset ? "Your password reset code" : "Your email verification code",
    text: `${heading}\n\n${explanation}\n\n${code}\n\nThis code expires in ${isReset ? "15" : "10"} minutes. If you did not request it, you can ignore this email.`,
    html: emailShell(content),
  });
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
  const actionLabel = isReset ? "Reset password" : "Verify email";
  const content = `<p style="margin:0 0 8px;color:#1d4ed8;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase">${isReset ? "Password reset" : "Email verification"}</p><h1 style="margin:0 0 14px;color:#173b64;font-size:25px;line-height:1.25">${heading}</h1><p style="margin:0 0 24px;color:#475569;font-size:16px;line-height:1.65">${explanation}</p><p style="margin:0 0 24px;text-align:center"><a href="${safeLink}" style="display:inline-block;padding:14px 24px;background:#1d4ed8;border-radius:10px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700">${actionLabel}</a></p><p style="margin:0;color:#64748b;font-size:13px;line-height:1.6">If the button does not work, copy and paste this link into your browser:<br><a href="${safeLink}" style="color:#1d4ed8;word-break:break-all">${safeLink}</a></p><p style="margin:18px 0 0;color:#64748b;font-size:13px;line-height:1.6">If you did not request this, you can ignore this email.</p>`;
  await sendResendEmail({
    from,
    to,
    subject: isReset ? "Reset your Bangkok Transit Guide password" : "Verify your Bangkok Transit Guide email",
    text: `${heading}\n\n${explanation}\n\n${link}\n\nIf you did not request this, you can ignore this email.`,
    html: emailShell(content),
  });
}
