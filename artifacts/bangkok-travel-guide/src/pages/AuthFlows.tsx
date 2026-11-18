import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { HandleSSOCallback, useAuth, useSignIn, useSignUp } from "@clerk/react";
import { Link, useLocation } from "wouter";
import {
  clearAuthRedirect,
  hasSignupConsent,
  readAuthRedirect,
  storeAuthRedirect,
  storeSignupConsent,
} from "../lib/auth-consent";
import "./AuthFlows.css";

const MIN_PASSWORD_LENGTH = 6;
const EMAIL_CODE_MIN_LENGTH = 6;
const EMAIL_CODE_MAX_LENGTH = 8;
const appBasePath = import.meta.env.BASE_URL.replace(/\/$/, "");

type AuthProps = { redirectUrl: string };
type FactorKind = "email_code" | "phone_code" | "totp" | "backup_code" | "passkey";

function passwordIssue(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "Use at least 6 characters.";
  return null;
}

function authErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null) {
    const candidate = error as { longMessage?: unknown; message?: unknown };
    if (typeof candidate.longMessage === "string" && candidate.longMessage.trim()) return candidate.longMessage;
    if (typeof candidate.message === "string" && candidate.message.trim()) return candidate.message;
  }
  return fallback;
}

function passwordError(error: unknown, fallback: string): string {
  const message = authErrorMessage(error, fallback);
  if (/password.*(length|characters)|minimum.*password|password.*too short/i.test(message)) {
    return `${message} Passwords must contain at least 6 characters on this page.`;
  }
  return message;
}

function fullUrl(path: string): string {
  return new URL(path, window.location.origin).toString();
}

function navigateAfterAuth(redirectUrl: string, decorateUrl: (url: string) => string): void {
  clearAuthRedirect();
  window.location.assign(decorateUrl(fullUrl(redirectUrl)));
}

function OAuthButton({
  redirectUrl,
  disabled,
  accepted,
  onError,
}: AuthProps & {
  disabled: boolean;
  accepted: boolean;
  onError: (message: string) => void;
}) {
  const { signIn } = useSignIn();
  const [busy, setBusy] = useState(false);
  const [oauthError, setOauthError] = useState("");

  const continueWithGoogle = async () => {
    setOauthError("");
    if (!accepted) {
      setOauthError("Check the Terms & Conditions and Privacy Policy box above to continue with Google.");
      return;
    }

    setBusy(true);
    storeSignupConsent();
    storeAuthRedirect(redirectUrl);
    try {
      const callbackUrl = fullUrl(`${appBasePath}/sso-callback`);
      const { error } = await signIn.sso({
        strategy: "oauth_google",
        redirectUrl: fullUrl(redirectUrl),
        redirectCallbackUrl: callbackUrl,
      });
      if (error) throw error;
    } catch (error) {
      setBusy(false);
      const message = authErrorMessage(error, "Google sign-in could not be started. Please try again.");
      setOauthError(message);
      onError(message);
    }
  };

  return (
    <>
      <button
        className="auth-provider-button"
        type="button"
        onClick={() => void continueWithGoogle()}
        disabled={disabled || busy}
      >
        <span className="auth-google-mark" aria-hidden="true">G</span>
        {busy ? "Connecting to Google…" : "Continue with Google"}
      </button>
      {oauthError && <p className="auth-feedback auth-feedback--error auth-provider-error" role="alert">{oauthError}</p>}
    </>
  );
}

export function CustomSignInForm({ redirectUrl }: AuthProps) {
  const { isSignedIn } = useAuth();
  const { signIn, fetchStatus } = useSignIn();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"password" | "forgot" | "reset" | "verify">("password");
  const [factor, setFactor] = useState<FactorKind>("email_code");
  const [googleConsent, setGoogleConsent] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const startedChallenge = useRef<string | null>(null);
  const busy = fetchStatus === "fetching";

  const supportedFactors = useMemo(
    () => signIn.supportedSecondFactors
      .map((item) => item.strategy)
      .filter((strategy): strategy is FactorKind =>
        strategy === "email_code"
        || strategy === "phone_code"
        || strategy === "totp"
        || strategy === "backup_code"
        || strategy === "passkey",
      ),
    [signIn.supportedSecondFactors],
  );
  const needsFactor = signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor";

  useEffect(() => {
    if (isSignedIn) setLocation(redirectUrl);
  }, [isSignedIn, redirectUrl, setLocation]);

  useEffect(() => {
    if (!needsFactor) {
      startedChallenge.current = null;
      return;
    }
    const challengeKey = signIn.id ?? signIn.status;
    if (startedChallenge.current === challengeKey) return;
    startedChallenge.current = challengeKey;
    if (!supportedFactors.length) {
      setError("This account requires a verification method that is not available here. Use another sign-in method or contact support.");
      return;
    }
    const preferred = supportedFactors.includes("email_code")
      ? "email_code"
      : supportedFactors.includes("totp")
        ? "totp"
        : supportedFactors[0];
    setFactor(preferred);
    if (preferred === "email_code" || preferred === "phone_code") {
      const send = preferred === "email_code" ? signIn.mfa.sendEmailCode() : signIn.mfa.sendPhoneCode();
      void send.then(({ error: sendError }) => {
        if (sendError) setError(authErrorMessage(sendError, "Could not send a verification code."));
        else setNotice("A verification code has been sent.");
      });
    }
  }, [needsFactor, signIn, supportedFactors]);

  const finalize = async () => {
    const { error: finalizeError } = await signIn.finalize({
      navigate: ({ decorateUrl }) => navigateAfterAuth(redirectUrl, decorateUrl),
    });
    if (finalizeError) setError(authErrorMessage(finalizeError, "Sign-in could not be completed."));
  };

  const handlePasswordSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const issue = passwordIssue(password);
    if (issue) {
      setError(issue);
      return;
    }
    const { error: signInError } = await signIn.password({ emailAddress: email.trim(), password });
    if (signInError) {
      setError(passwordError(signInError, "Email or password is incorrect."));
      return;
    }
    if (signIn.status === "complete") await finalize();
    else if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") setMode("verify");
    else if (signIn.status === "needs_new_password") setMode("reset");
    else setError("Sign-in needs another verification step. Follow the instructions or try again.");
  };

  const sendResetCode = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Enter the email address for your account.");
      return;
    }
    const { error: createError } = await signIn.create({ identifier: email.trim() });
    if (createError) {
      setError(authErrorMessage(createError, "Could not start password recovery."));
      return;
    }
    const { error: sendError } = await signIn.resetPasswordEmailCode.sendCode();
    if (sendError) {
      setError(authErrorMessage(sendError, "Could not send the password reset code."));
      return;
    }
    setCodeSent(true);
    setNotice("If the account can receive a reset code, an email will arrive shortly.");
  };

  const verifyResetCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const { error: verifyError } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (verifyError) setError(authErrorMessage(verifyError, "That verification code could not be confirmed."));
    else setMode("reset");
  };

  const submitNewPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const issue = passwordIssue(password);
    if (issue) {
      setError(issue);
      return;
    }
    const { error: submitError } = await signIn.resetPasswordEmailCode.submitPassword({
      password,
      signOutOfOtherSessions: true,
    });
    if (submitError) {
      setError(passwordError(submitError, "The new password could not be saved."));
      return;
    }
    if (signIn.status === "complete") await finalize();
    else setError("Password reset needs another verification step. Please try signing in again.");
  };

  const sendFactorCode = async (nextFactor: FactorKind) => {
    setError("");
    setNotice("");
    setFactor(nextFactor);
    if (nextFactor === "email_code") {
      const { error: sendError } = await signIn.mfa.sendEmailCode();
      if (sendError) setError(authErrorMessage(sendError, "Could not send an email verification code."));
      else setNotice("A verification code has been sent.");
    } else if (nextFactor === "phone_code") {
      const { error: sendError } = await signIn.mfa.sendPhoneCode();
      if (sendError) setError(authErrorMessage(sendError, "Could not send an SMS verification code."));
      else setNotice("A verification code has been sent.");
    } else if (nextFactor === "passkey") {
      const { error: passkeyError } = await signIn.mfa.passkey();
      if (passkeyError) setError(authErrorMessage(passkeyError, "Passkey verification could not be started."));
      else if (signIn.status === "complete") await finalize();
    }
  };

  const verifyFactor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    let result: { error: { message?: string; longMessage?: string } | null };
    if (factor === "email_code") result = await signIn.mfa.verifyEmailCode({ code: code.trim() });
    else if (factor === "phone_code") result = await signIn.mfa.verifyPhoneCode({ code: code.trim() });
    else if (factor === "totp") result = await signIn.mfa.verifyTOTP({ code: code.trim() });
    else if (factor === "backup_code") result = await signIn.mfa.verifyBackupCode({ code: code.trim() });
    else {
      setError("Choose an available verification method.");
      return;
    }
    if (result.error) {
      setError(authErrorMessage(result.error, "The verification code was not accepted."));
      return;
    }
    if (signIn.status === "complete") await finalize();
    else setError("Another verification step is still required.");
  };

  const startForgotPassword = () => {
    setMode("forgot");
    setError("");
    setNotice("");
    setCodeSent(false);
    setPassword("");
    setCode("");
    void signIn.reset();
  };

  return (
    <section className="auth-card" aria-labelledby="auth-form-title">
      <div className="auth-card-heading">
        <p className="auth-card-eyebrow">YOUR BANGKOK GUIDE</p>
        <h1 id="auth-form-title">
          {needsFactor || mode === "verify" ? "Verify it’s you" : mode === "forgot" ? "Reset your password" : mode === "reset" ? "Choose a new password" : "Welcome back"}
        </h1>
        <p>
          {needsFactor || mode === "verify"
            ? "Complete the extra check to securely access your account."
            : mode === "forgot"
              ? "We’ll email a one-time code to your account."
              : mode === "reset"
                ? "Choose a password between 6 and 10 characters."
                : "Sign in to open your saved places and trip plans."}
        </p>
      </div>

      {error && <p className="auth-feedback auth-feedback--error" role="alert">{error}</p>}
      {notice && <p className="auth-feedback auth-feedback--notice" role="status">{notice}</p>}

      {needsFactor || mode === "verify" ? (
        <form className="auth-form" onSubmit={verifyFactor}>
          {supportedFactors.length > 1 && (
            <label>
              Verification method
              <select value={factor} onChange={(event) => void sendFactorCode(event.target.value as FactorKind)}>
                {supportedFactors.map((item) => <option key={item} value={item}>{item.replace("_", " ")}</option>)}
              </select>
            </label>
          )}
          {factor === "passkey" ? (
            <button className="auth-submit" type="button" onClick={() => void sendFactorCode("passkey")} disabled={busy}>Use passkey</button>
          ) : (
            <label>
              {factor === "totp" ? "Authenticator code" : factor === "backup_code" ? "Backup code" : "Verification code"}
              <input
                className="auth-code-input"
                type="text"
                inputMode={factor === "backup_code" ? "text" : "numeric"}
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
              />
            </label>
          )}
          {factor !== "passkey" && <button className="auth-submit" type="submit" disabled={busy}>Verify and sign in</button>}
          {(factor === "email_code" || factor === "phone_code") && (
            <button className="auth-text-button" type="button" disabled={busy} onClick={() => void sendFactorCode(factor)}>Send a new code</button>
          )}
          <button className="auth-text-button" type="button" onClick={() => { setMode("password"); setCode(""); setError(""); void signIn.reset(); }}>Start over</button>
        </form>
      ) : mode === "forgot" ? (
        !codeSent ? (
          <form className="auth-form" onSubmit={(event) => { event.preventDefault(); void sendResetCode(); }}>
            <label>Email address
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </label>
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Sending code…" : "Email me a reset code"}</button>
            <button className="auth-text-button" type="button" onClick={() => setMode("password")}>Back to sign in</button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={(event) => void verifyResetCode(event)}>
            <label>Email verification code
              <input className="auth-code-input" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required />
            </label>
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Checking code…" : "Verify code"}</button>
            <button className="auth-text-button" type="button" disabled={busy} onClick={() => void sendResetCode()}>Send another code</button>
          </form>
        )
      ) : mode === "reset" ? (
        <form className="auth-form" onSubmit={(event) => void submitNewPassword(event)}>
          <label>New password
            <input
              type={passwordVisible ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
            <small>At least 6 characters</small>
          </label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
          <button className="auth-text-button" type="button" onClick={() => setMode("password")}>Back to sign in</button>
        </form>
      ) : (
        <>
          <form className="auth-form" onSubmit={(event) => void handlePasswordSignIn(event)}>
            <label>Email address
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </label>
            <div className="auth-password-field">
              <label>Password
                <input
                  type={passwordVisible ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  aria-describedby="auth-password-rule"
                  required
                />
              </label>
              <small id="auth-password-rule">At least 6 characters · <button className="auth-text-button" type="button" onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? "Hide" : "Show"}</button></small>
            </div>
            <button className="auth-text-button auth-forgot-link" type="button" onClick={startForgotPassword}>Forgot password?</button>
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <label className="auth-consent-checkbox auth-google-consent">
            <input type="checkbox" checked={googleConsent} onChange={(event) => setGoogleConsent(event.target.checked)} />
            <span>Required for Google sign-in: I agree to the <Link href="/terms-of-use">Terms &amp; Conditions</Link> and <Link href="/privacy-policy">Privacy Policy</Link>, including if Google creates my account.</span>
          </label>
          <OAuthButton redirectUrl={redirectUrl} disabled={busy} accepted={googleConsent} onError={setError} />
        </>
      )}

      <div className="auth-card-links">
        <p>New to the guide? <Link href={`/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`}>Create an account</Link></p>
      </div>
    </section>
  );
}

export function CustomSignUpForm({ redirectUrl }: AuthProps) {
  const { isSignedIn } = useAuth();
  const { signUp, fetchStatus } = useSignUp();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [oauthCompleting, setOauthCompleting] = useState(false);
  const oauthCompletionStarted = useRef(false);
  const busy = fetchStatus === "fetching" || oauthBusy;
  const verificationRequired = signUp.status === "missing_requirements"
    && signUp.unverifiedFields.includes("email_address")
    && signUp.missingFields.length === 0;
  const oauthPending = signUp.status === "missing_requirements"
    && !verificationRequired
    && new URLSearchParams(window.location.search).get("oauth") === "1";

  useEffect(() => {
    if (isSignedIn) setLocation(redirectUrl);
  }, [isSignedIn, redirectUrl, setLocation]);

  useEffect(() => {
    if (!oauthPending || oauthCompletionStarted.current) return;
    oauthCompletionStarted.current = true;
    setOauthCompleting(true);
    void (async () => {
      if (!hasSignupConsent()) {
        setError("Please review and accept the Terms & Conditions and Privacy Policy before finishing signup.");
        setOauthCompleting(false);
        return;
      }
      const { error: updateError } = await signUp.update({ legalAccepted: true });
      if (updateError) {
        setError(authErrorMessage(updateError, "Google signup could not be completed."));
        setOauthCompleting(false);
        return;
      }
      if (signUp.status === "complete") {
        const { error: finalizeError } = await signUp.finalize({
          navigate: ({ decorateUrl }) => navigateAfterAuth(redirectUrl, decorateUrl),
        });
        if (finalizeError) setError(authErrorMessage(finalizeError, "Google signup could not be completed."));
      } else {
        setError("Google sign-in needs more account details than this form can request. Please use email signup or contact support.");
      }
      setOauthCompleting(false);
    })();
  }, [oauthPending, redirectUrl, signUp]);

  const finalizeSignup = async () => {
    const { error: finalizeError } = await signUp.finalize({
      navigate: ({ decorateUrl }) => navigateAfterAuth(redirectUrl, decorateUrl),
    });
    if (finalizeError) setError(authErrorMessage(finalizeError, "Your account could not be activated."));
  };

  const handleSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!hasSignupConsent()) {
      setError("Please accept the Terms & Conditions and Privacy Policy before signing up.");
      return;
    }
    const issue = passwordIssue(password);
    if (issue) {
      setError(issue);
      return;
    }
    const { error: createError } = await signUp.password({
      emailAddress: email.trim(),
      password,
      legalAccepted: true,
    });
    if (createError) {
      setError(passwordError(createError, "Your account could not be created."));
      return;
    }
    const { error: sendError } = await signUp.verifications.sendEmailCode();
    if (sendError) setError(authErrorMessage(sendError, "Could not send the verification code."));
    else setNotice(`We sent a verification code to ${email.trim()}.`);
  };

  const verifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (code.trim().length < EMAIL_CODE_MIN_LENGTH || code.trim().length > EMAIL_CODE_MAX_LENGTH) {
      setError(`Enter the ${EMAIL_CODE_MIN_LENGTH}–${EMAIL_CODE_MAX_LENGTH} digit code from your email.`);
      return;
    }
    const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
    if (verifyError) {
      setError(authErrorMessage(verifyError, "That verification code could not be confirmed."));
      return;
    }
    if (signUp.status === "complete") await finalizeSignup();
    else setError("Email verified, but more signup information is required.");
  };

  const resendCode = async () => {
    setError("");
    const { error: sendError } = await signUp.verifications.sendEmailCode();
    if (sendError) setError(authErrorMessage(sendError, "Could not send another code."));
    else setNotice("A new verification code has been sent.");
  };

  const continueWithGoogle = async () => {
    setError("");
    setOauthBusy(true);
    storeSignupConsent();
    storeAuthRedirect(redirectUrl);
    const { error: ssoError } = await signUp.sso({
      strategy: "oauth_google",
      redirectUrl: fullUrl(redirectUrl),
      redirectCallbackUrl: fullUrl(`${appBasePath}/sso-callback`),
      legalAccepted: true,
    });
    if (ssoError) {
      setOauthBusy(false);
      setError(authErrorMessage(ssoError, "Google signup could not be started."));
    }
  };

  return (
    <section className="auth-card" aria-labelledby="auth-form-title">
      <div className="auth-card-heading">
        <p className="auth-card-eyebrow">START PLANNING</p>
        <h1 id="auth-form-title">{oauthPending ? "Finishing your signup" : verificationRequired ? "Verify your email" : "Create your account"}</h1>
        <p>{oauthPending ? "Confirm your account details to continue." : verificationRequired ? `Enter the code we sent to ${signUp.emailAddress ?? email}.` : "Save places and build a Bangkok itinerary."}</p>
      </div>
      {error && <p className="auth-feedback auth-feedback--error" role="alert">{error}</p>}
      {notice && <p className="auth-feedback auth-feedback--notice" role="status">{notice}</p>}
      {oauthPending ? (
        <p className="auth-feedback auth-feedback--notice" role="status">{oauthCompleting ? "Completing secure Google signup…" : "Continue to finish signup."}</p>
      ) : verificationRequired ? (
        <form className="auth-form" onSubmit={(event) => void verifyEmail(event)}>
          <label>Email verification code
            <input
              className="auth-code-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, EMAIL_CODE_MAX_LENGTH))}
              minLength={EMAIL_CODE_MIN_LENGTH}
              maxLength={EMAIL_CODE_MAX_LENGTH}
              required
            />
          </label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Verifying…" : "Verify email"}</button>
          <button className="auth-text-button" type="button" onClick={() => void resendCode()} disabled={busy}>Send a new code</button>
          <button className="auth-text-button" type="button" onClick={() => { void signUp.reset(); setCode(""); setNotice(""); }}>Use a different email</button>
        </form>
      ) : (
        <>
          <form className="auth-form" onSubmit={(event) => void handleSignup(event)}>
            <label>Email address
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </label>
            <div className="auth-password-field">
              <label>Password
                <input
                  type={passwordVisible ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  aria-describedby="auth-signup-password-rule"
                  required
                />
              </label>
              <small id="auth-signup-password-rule">At least 6 characters · <button className="auth-text-button" type="button" onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? "Hide" : "Show"}</button></small>
            </div>
            <p className="auth-legal-note">By continuing, you confirm that you accepted the Terms &amp; Conditions and Privacy Policy.</p>
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <OAuthButton redirectUrl={redirectUrl} disabled={busy} accepted={hasSignupConsent()} onError={setError} />
        </>
      )}
      <div className="auth-card-links">
        <p>Already have an account? <Link href={`/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`}>Sign in</Link></p>
      </div>
    </section>
  );
}

export function AuthSsoCallback() {
  const [, setLocation] = useLocation();
  const returnTo = readAuthRedirect() ?? "/";
  return (
    <div className="auth-card auth-callback" role="status">
      <p className="auth-card-eyebrow">SECURE SIGN-IN</p>
      <h1>Completing Google sign-in…</h1>
      <p>Please wait while we verify your account.</p>
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const destination = readAuthRedirect() ?? "/";
          clearAuthRedirect();
          window.location.assign(decorateUrl(fullUrl(destination)));
        }}
        navigateToSignIn={() => setLocation(`/sign-in?redirect_url=${encodeURIComponent(returnTo)}`)}
        navigateToSignUp={() => setLocation(`/sign-up?oauth=1&redirect_url=${encodeURIComponent(returnTo)}`)}
      />
    </div>
  );
}
