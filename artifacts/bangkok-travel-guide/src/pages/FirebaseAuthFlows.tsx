import { useEffect, useState, type FormEvent } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
  type User,
} from "firebase/auth";
import { Link } from "wouter";
import { getFirebaseAuth } from "../lib/firebase";
import { hasSignupConsent } from "../lib/auth-consent";
import { getSafeErrorMessage } from "../lib/connectionStatus";
import "./AuthFlows.css";

const MIN_PASSWORD_LENGTH = 6;
const PENDING_VERIFICATION_EMAIL_KEY = "btg.pending-verification-email";

function getPendingVerificationEmail(): string {
  try {
    return window.sessionStorage.getItem(PENDING_VERIFICATION_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

function clearPendingVerificationEmail(): void {
  try {
    window.sessionStorage.removeItem(PENDING_VERIFICATION_EMAIL_KEY);
  } catch {
    // Verification can still complete when browser storage is unavailable.
  }
}

function messageFor(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code);
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
      return "Email or password is incorrect.";
    }
    if (code === "auth/email-already-in-use") return "An account already uses this email. Sign in or reset its password.";
    if (code === "auth/weak-password") return "Password must be at least 6 characters.";
    if (code === "auth/popup-closed-by-user") return "Google sign-in was cancelled. Try again when ready.";
    if (code === "auth/network-request-failed") return "The connection is slow or unavailable. Check your Wi-Fi and try again.";
    if (code === "auth/unauthorized-domain") return "Sign-in is unavailable for this website right now. Please try again later.";
    if (code === "auth/account-exists-with-different-credential") {
      return "An account already uses this email. Sign in using its existing method.";
    }
  }
  return getSafeErrorMessage(error, fallback);
}

async function requestAuthEmail(
  path: string,
  payload: Record<string, string> = {},
  user?: User,
): Promise<void> {
  const token = user ? await user.getIdToken(true) : null;
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const error = new Error("The email could not be sent. Please try again.");
    Object.assign(error, { status: response.status });
    throw error;
  }
}

function GoogleButton({
  onComplete,
  onError,
}: {
  onComplete: (user: User) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const continueWithGoogle = async () => {
    setBusy(true);
    const auth = getFirebaseAuth();
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      if (!result.user.emailVerified) throw new Error("Google did not confirm this email address.");
      onComplete(result.user);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error
        ? String((error as { code: unknown }).code)
        : "";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        try {
          await signInWithRedirect(auth, new GoogleAuthProvider());
          return;
        } catch (redirectError) {
          onError(messageFor(redirectError, "Google sign-in could not be started."));
        }
      } else {
        onError(messageFor(error, "Google sign-in could not be completed."));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button className="auth-provider-button" type="button" onClick={() => void continueWithGoogle()} disabled={busy}>
      <span className="auth-google-mark" aria-hidden="true">G</span>
      {busy ? "Connecting to Google…" : "Continue with Google"}
    </button>
  );
}

export function FirebaseSignInForm({ redirectUrl }: { redirectUrl: string }) {
  const auth = getFirebaseAuth();
  const resetModeRequested = new URLSearchParams(window.location.search).get("mode") === "forgot";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"sign-in" | "forgot" | "reset-code" | "reset" | "verify">(
    new URLSearchParams(window.location.search).get("mode") === "forgot" ? "forgot" : "sign-in",
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    new URLSearchParams(window.location.search).has("verified")
      ? "Email verified. You can now sign in."
      : "",
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (user) => {
    if (user?.emailVerified && !resetModeRequested) window.location.assign(redirectUrl);
  }), [auth, redirectUrl, resetModeRequested]);

  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!credential.user.emailVerified) {
        await requestAuthEmail("/api/auth/email/verification", {}, credential.user);
        setMode("verify");
        setNotice("Enter the 6-digit code we sent to your email to finish verification.");
        return;
      }
      window.location.assign(redirectUrl);
    } catch (signInError) {
      setError(messageFor(signInError, "Sign-in could not be completed."));
    } finally {
      setBusy(false);
    }
  };

  const requestResetCode = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await requestAuthEmail("/api/auth/password-reset", { email: email.trim() });
      setCode("");
      setNewPassword("");
      setMode("reset-code");
      setNotice("If an account matches, we requested a reset code. Check your inbox and spam folder.");
    } catch (resetError) {
      setError(messageFor(resetError, "The reset email could not be sent. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const sendResetEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void requestResetCode();
  };

  const resendResetCode = () => {
    setError("");
    void requestResetCode();
  };

  const verifyResetCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await requestAuthEmail("/api/auth/password-reset/verify", {
        email: email.trim(),
        code: code.trim(),
      });
      setNewPassword("");
      setMode("reset");
      setNotice("Code verified. You can now choose a new password.");
    } catch (verificationError) {
      setError(messageFor(verificationError, "That code could not be verified."));
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setError("");
    setBusy(true);
    try {
      if (auth.currentUser) {
        await requestAuthEmail("/api/auth/email/verification", {}, auth.currentUser);
      } else {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        await requestAuthEmail("/api/auth/email/verification", {}, credential.user);
      }
      setNotice("A new 6-digit verification code has been sent.");
    } catch (resendError) {
      setError(messageFor(resendError, "A verification link could not be sent."));
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in with your email and password first, then enter the verification code.");
      setMode("sign-in");
      return;
    }
    setBusy(true);
    try {
      await requestAuthEmail("/api/auth/email/verification/confirm", { code: code.trim() }, user);
      await user.reload();
      await user.getIdToken(true);
      setNotice("Email verified. Your account is ready.");
      window.location.assign(redirectUrl);
    } catch (verificationError) {
      setError(messageFor(verificationError, "That code could not be verified."));
    } finally {
      setBusy(false);
    }
  };

  const submitPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Verify your 6-digit reset code first.");
      setMode("reset-code");
      return;
    }
    if (Array.from(newPassword).length < MIN_PASSWORD_LENGTH) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      await requestAuthEmail("/api/auth/password-reset/confirm", {
        email: email.trim(),
        code: code.trim(),
        password: newPassword,
      });
      setCode("");
      setNewPassword("");
      setMode("sign-in");
      setNotice("Password updated. Sign in with your new password.");
    } catch (resetError) {
      setError(messageFor(resetError, "The password could not be reset."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="auth-card" aria-labelledby="firebase-sign-in-title">
      <div className="auth-card-heading">
        <p className="auth-card-eyebrow">YOUR BANGKOK GUIDE</p>
        <h1 id="firebase-sign-in-title">
          {mode === "forgot" ? "Reset your password" : mode === "reset-code" ? "Verify reset code" : mode === "reset" ? "Choose a new password" : mode === "verify" ? "Verify your email" : "Welcome back"}
        </h1>
        <p>
          {mode === "forgot"
            ? "We’ll send a secure reset code to your email."
            : mode === "reset-code"
              ? "Enter the 6-digit code sent to your email before choosing a new password."
            : mode === "reset"
              ? "Your reset code is verified. Choose a new password."
            : mode === "verify"
              ? "Enter the 6-digit code sent to your email."
              : "Sign in to open your saved places and trip plans."}
        </p>
      </div>
      {error && <p className="auth-feedback auth-feedback--error" role="alert">{error}</p>}
      {notice && <p className="auth-feedback auth-feedback--notice" role="status">{notice}</p>}
      {mode === "forgot" ? (
        <form className="auth-form" onSubmit={(event) => void sendResetEmail(event)}>
          <label>Email address
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Email me a reset code"}</button>
          <button className="auth-text-button" type="button" onClick={() => { setMode("sign-in"); setError(""); setNotice(""); }}>Back to sign in</button>
        </form>
      ) : mode === "reset-code" ? (
        <form className="auth-form" onSubmit={(event) => void verifyResetCode(event)}>
          <label>6-digit reset code
            <input
              className="auth-code-input"
              name="reset-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              minLength={6}
              maxLength={6}
              required
            />
          </label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Verifying…" : "Verify code"}</button>
          <button className="auth-text-button" type="button" onClick={resendResetCode} disabled={busy}>{busy ? "Sending…" : "Send a new code"}</button>
          <button className="auth-text-button" type="button" onClick={() => { setMode("sign-in"); setCode(""); setError(""); setNotice(""); }}>Back to sign in</button>
        </form>
      ) : mode === "reset" ? (
        <form className="auth-form" onSubmit={(event) => void submitPasswordReset(event)}>
          <label>New password
            <input
              name="password-reset-new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
          </label>
          <small>At least 6 characters</small>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Saving…" : "Reset password"}</button>
          <button className="auth-text-button" type="button" onClick={() => { setMode("sign-in"); setError(""); setNotice(""); }}>Back to sign in</button>
        </form>
      ) : mode === "verify" ? (
        <form className="auth-form" onSubmit={(event) => void verifyEmail(event)}>
          <label>6-digit verification code
            <input name="verification-code" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} minLength={6} maxLength={6} required />
          </label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Verifying…" : "Verify email"}</button>
          <button className="auth-text-button" type="button" onClick={() => void resendVerification()} disabled={busy}>{busy ? "Sending…" : "Send a new code"}</button>
          <button className="auth-text-button" type="button" onClick={() => { setMode("sign-in"); setError(""); setNotice(""); }}>Back to sign in</button>
        </form>
      ) : (
        <>
          <form className="auth-form" onSubmit={(event) => void handleSignIn(event)}>
            <label>Email address
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </label>
            <label>Password
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" minLength={MIN_PASSWORD_LENGTH} required />
            </label>
            <small>At least 6 characters</small>
            <button className="auth-text-button auth-forgot-link" type="button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }}>Forgot password?</button>
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <GoogleButton onComplete={() => window.location.assign(redirectUrl)} onError={setError} />
        </>
      )}
      <div className="auth-card-links">
        <p>New to the guide? <Link href={`/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`}>Create an account</Link></p>
      </div>
    </section>
  );
}

export function FirebaseSignUpForm({ redirectUrl }: { redirectUrl: string }) {
  const auth = getFirebaseAuth();
  const [email, setEmail] = useState(getPendingVerificationEmail);
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [code, setCode] = useState("");
  const [verificationSent, setVerificationSent] = useState(() => Boolean(getPendingVerificationEmail()));
  const [verificationComplete, setVerificationComplete] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (user) => {
    if (user?.emailVerified) window.location.assign(redirectUrl);
  }), [auth, redirectUrl]);

  const createAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!hasSignupConsent()) {
      setError("Please review and accept the Terms & Conditions and Privacy Policy before signing up.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      if (displayName.trim()) await updateProfile(credential.user, { displayName: displayName.trim() });
      try {
        window.sessionStorage.setItem(PENDING_VERIFICATION_EMAIL_KEY, normalizedEmail);
      } catch {
        // Keep the current-page verification flow usable without browser storage.
      }
      setEmail(normalizedEmail);
      setVerificationSent(true);
      await requestAuthEmail("/api/auth/email/verification", {}, credential.user);
      setNotice(`We sent a verification code to ${normalizedEmail}. Enter it below to verify your email.`);
    } catch (signupError) {
      setError(messageFor(signupError, "Your account could not be created."));
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const user = auth.currentUser;
    setBusy(true);
    try {
      await requestAuthEmail("/api/auth/email/verification/confirm", {
        email: email.trim(),
        code: code.trim(),
      });
      clearPendingVerificationEmail();
      if (user) {
        try {
          await user.reload();
          await user.getIdToken(true);
          window.location.assign(redirectUrl);
          return;
        } catch {
          // The server verified the email; an expired client session only requires a fresh sign-in.
        }
      }
      setVerificationComplete(true);
      setNotice("Email verified. Sign in with your email and password to continue.");
    } catch (verificationError) {
      setError(messageFor(verificationError, "That code could not be verified."));
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setError("");
    setBusy(true);
    try {
      await requestAuthEmail("/api/auth/email/verification/resend", { email: email.trim() });
      setNotice("If the account still needs verification, a new code was requested. Check your inbox and spam. If you already verified, sign in instead.");
    } catch (sendError) {
      setError(messageFor(sendError, "The verification code could not be sent."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="auth-card" aria-labelledby="firebase-sign-up-title">
      <div className="auth-card-heading">
        <p className="auth-card-eyebrow">START PLANNING</p>
        <h1 id="firebase-sign-up-title">Create your account</h1>
        <p>Save places and build a Bangkok itinerary.</p>
      </div>
      {error && <p className="auth-feedback auth-feedback--error" role="alert">{error}</p>}
      {notice && <p className="auth-feedback auth-feedback--notice" role="status">{notice}</p>}
      {verificationSent && verificationComplete ? (
        <p className="auth-feedback auth-feedback--notice" role="status">
          Email verified. <Link href={`/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`}>Sign in with your email and password.</Link>
        </p>
      ) : verificationSent ? (
        <form className="auth-form" onSubmit={(event) => void verifyEmail(event)}>
          <p>We sent a 6-digit code to <strong>{email}</strong>.</p>
          <label>Email verification code
            <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} minLength={6} maxLength={6} required />
          </label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Verifying…" : "Verify email"}</button>
          <button className="auth-text-button" type="button" onClick={() => void resendVerification()} disabled={busy}>Send a new code</button>
        </form>
      ) : (
        <>
          <form className="auth-form" onSubmit={(event) => void createAccount(event)}>
            <label>Name <span>(optional)</span>
              <input type="text" value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" maxLength={80} />
            </label>
            <label>Email address
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </label>
            <label>Password
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
            </label>
            <small>At least 6 characters</small>
            <p className="auth-legal-note">By continuing, you confirm that you accepted the Terms &amp; Conditions and Privacy Policy.</p>
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <GoogleButton
            onComplete={() => window.location.assign(redirectUrl)}
            onError={setError}
          />
        </>
      )}
      <div className="auth-card-links">
        <p>Already have an account? <Link href={`/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`}>Sign in</Link></p>
      </div>
    </section>
  );
}
