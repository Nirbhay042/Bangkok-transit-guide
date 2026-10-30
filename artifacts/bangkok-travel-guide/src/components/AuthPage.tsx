import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { authUrl, useAuth } from "../lib/auth-client";
import { getStaticTranslation, useLanguage } from "../i18n/LanguageProvider";
import { LanguageMenu } from "../i18n/LanguageMenu";

type InitialAuthMode = "sign-in" | "sign-up" | "forgot-password" | "reset-password";
type AuthStep = "sign-in" | "sign-up" | "verify-email" | "forgot-password" | "reset-password";

type AuthPageProps = {
  mode: InitialAuthMode;
  redirectUrl: string;
  signInUrl: string;
  signUpUrl: string;
};

async function postAuth(
  path: string,
  payload: Record<string, string>,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  return { ok: response.ok, status: response.status, body };
}

export function AuthPage({ mode, redirectUrl, signInUrl, signUpUrl }: AuthPageProps) {
  const { isLoaded, isSignedIn } = useAuth();
  const [, setLocation] = useLocation();
  const { locale } = useLanguage();
  const t = (value: string) => getStaticTranslation(locale, value);
  const initialStep: AuthStep = mode === "forgot-password"
    ? "forgot-password"
    : mode === "reset-password"
      ? "reset-password"
      : mode;
  const [step, setStep] = useState<AuthStep>(initialStep);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();

  useEffect(() => {
    if (isLoaded && isSignedIn) setLocation(redirectUrl);
  }, [isLoaded, isSignedIn, redirectUrl, setLocation]);

  function beginStep(next: AuthStep) {
    setError("");
    setNotice("");
    setStep(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (step === "sign-in" || step === "sign-up") {
        const route = authUrl(step === "sign-in" ? "/login" : "/signup");
        const result = await postAuth(route, { email, password });
        if (result.body.verificationRequired === true) {
          setEmail(typeof result.body.email === "string" ? result.body.email : email);
          setCode("");
          beginStep("verify-email");
          if (!result.ok) setError(String(result.body.error ?? t("We could not send a verification code right now.")));
          else setNotice(t("Check your email for a six-digit verification code."));
          return;
        }
        if (!result.ok) {
          setError(String(result.body.error ?? t("Something went wrong. Please try again.")));
          return;
        }
        await refresh();
        setLocation(redirectUrl);
        return;
      }

      if (step === "verify-email") {
        const result = await postAuth(authUrl("/verify-email"), { email, code });
        if (!result.ok) {
          setError(String(result.body.error ?? t("That code could not be verified.")));
          return;
        }
        await refresh();
        setLocation(redirectUrl);
        return;
      }

      if (step === "forgot-password") {
        const result = await postAuth(authUrl("/password/forgot"), { email });
        if (!result.ok) {
          setError(String(result.body.error ?? t("Please wait before trying again.")));
          return;
        }
        setCode("");
        setPassword("");
        setStep("reset-password");
        setNotice(t("If an account matches that email, a reset code will be sent."));
        return;
      }

      const result = await postAuth(authUrl("/password/reset"), { email, code, password });
      if (!result.ok) {
        setError(String(result.body.error ?? t("That code could not be used.")));
        return;
      }
      setPassword("");
      setCode("");
      setStep("sign-in");
      setNotice(t("Password updated. Sign in with your new password."));
    } catch {
      setError(t("We could not reach the server. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await postAuth(authUrl("/resend-verification"), { email });
      if (!result.ok) {
        setError(String(result.body.error ?? t("Please wait before requesting another code.")));
        return;
      }
      setNotice(t("If verification is needed, a new code will be sent."));
    } catch {
      setError(t("We could not reach the server. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  const heading = {
    "sign-in": t("Sign in"),
    "sign-up": t("Create your account"),
    "verify-email": t("Check your email"),
    "forgot-password": t("Reset your password"),
    "reset-password": t("Choose a new password"),
  }[step];

  return (
    <div className="auth-page auth-page--video">
      <video
        className="auth-page-background-video"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        controls={false}
        tabIndex={-1}
        aria-hidden="true"
        poster={`${import.meta.env.BASE_URL}media/bangkok-signin-poster.jpg`}
      >
        <source src={`${import.meta.env.BASE_URL}media/bangkok-signin-background.mp4`} type="video/mp4" />
      </video>
      <div className="auth-intro">
        <LanguageMenu />
        <Link href="/" className="wordmark auth-brand-wordmark" aria-label="Bangkok Transit Guide home">
          <img
            className="auth-brand-full-logo"
            src={`${import.meta.env.BASE_URL}bangkok-transit-guide-logo.png`}
            alt="Bangkok Transit Guide"
          />
        </Link>
        <p>{t("Sign in to continue")}<br /><em>{t("your Bangkok plans.")}</em></p>
        <span>{t("Access your saved places and trip itineraries.")}</span>
      </div>

      <section className="auth-card" aria-labelledby="auth-heading">
        <div className="auth-card-heading">
          <p className="auth-card-eyebrow">{t("BANGKOK TRANSIT GUIDE")}</p>
          <h1 id="auth-heading">{heading}</h1>
          {step === "verify-email" && <p>{t("Enter the six-digit code sent to")} <strong>{email}</strong></p>}
          {step === "reset-password" && <p>{t("Enter the reset code sent to")} <strong>{email}</strong></p>}
        </div>

        <form className="auth-form" onSubmit={submit}>
          {(step === "forgot-password" || step === "reset-password") && (
            <label>
              <span>{t("Email address")}</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                maxLength={254}
                placeholder="you@example.com"
              />
            </label>
          )}

          {(step === "sign-in" || step === "sign-up") && (
            <>
              <label>
                <span>{t("Email address")}</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  maxLength={254}
                  placeholder="you@example.com"
                />
              </label>
              <label>
                <span>{t("Password")}</span>
                <input
                  type="password"
                  name="password"
                  autoComplete={step === "sign-in" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={step === "sign-up" ? 8 : undefined}
                  maxLength={15}
                />
                <small>{t("At least 8 characters")}</small>
              </label>
            </>
          )}

          {(step === "verify-email" || step === "reset-password") && (
            <label>
              <span>{t("Six-digit code")}</span>
              <input
                className="auth-code-input"
                type="text"
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                maxLength={6}
                placeholder="000000"
              />
            </label>
          )}

          {step === "reset-password" && (
            <label>
              <span>{t("New password")}</span>
              <input
                type="password"
                name="new-password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                maxLength={15}
              />
              <small>{t("At least 8 characters")}</small>
            </label>
          )}

          {error && <p className="auth-feedback auth-feedback--error" role="alert">{error}</p>}
          {notice && <p className="auth-feedback auth-feedback--notice" role="status">{notice}</p>}

          <button className="auth-submit" type="submit" disabled={busy || !isLoaded}>
            {busy ? t("Please wait…") : {
              "sign-in": t("Sign in"),
              "sign-up": t("Create account"),
              "verify-email": t("Verify email"),
              "forgot-password": t("Send reset code"),
              "reset-password": t("Update password"),
            }[step]}
          </button>
        </form>

        <div className="auth-card-links">
          {step === "sign-in" && (
            <>
              <button type="button" className="auth-text-button" onClick={() => beginStep("forgot-password")}>
                {t("Forgot password?")}
              </button>
              <p>{t("New to Bangkok Transit Guide?")} <Link href={signUpUrl}>{t("Create an account")}</Link></p>
            </>
          )}
          {step === "sign-up" && (
            <p>{t("Already have an account?")} <Link href={signInUrl}>{t("Sign in")}</Link></p>
          )}
          {step === "verify-email" && (
            <>
              <button type="button" className="auth-text-button" onClick={() => void resendVerification()} disabled={busy}>
                {t("Resend verification code")}
              </button>
              <p><button type="button" className="auth-text-button" onClick={() => beginStep("sign-in")}>{t("Back to sign in")}</button></p>
            </>
          )}
          {step === "forgot-password" && (
            <p><button type="button" className="auth-text-button" onClick={() => beginStep("sign-in")}>{t("Back to sign in")}</button></p>
          )}
          {step === "reset-password" && (
            <p><button type="button" className="auth-text-button" onClick={() => beginStep("forgot-password")}>{t("Request another reset code")}</button></p>
          )}
        </div>
      </section>
    </div>
  );
}
