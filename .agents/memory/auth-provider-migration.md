---
name: Bangkok guide auth migration
description: The chosen authentication and email providers, and the account-continuity requirement.
---

Use Firebase Authentication for sign-in, signup, optional Google OAuth, and password storage. Send time-limited, single-use email verification and password-reset codes using this Repl's project-specific `RESEND_API_KEY`, not a shared Replit Resend connector; update verification/password state with Firebase Admin. Preserve existing user-linked app data and admin/moderator access; if old password credentials cannot be transferred safely, require a password reset rather than losing the account.

**Why:** the user chose Firebase and Resend after Clerk's managed password rules blocked their requested policy, and chose to isolate the new Resend key to Bangkok Transit Guide because the shared connector lists multiple apps.

**How to apply:** Keep other apps' shared connector settings unchanged and store the sender key only in this Repl's Secrets. Use the Preview Firebase project for Production, as requested. Treat provider replacement as a staged migration: verify Firebase configuration, account-ID mapping, and Preview sign-in plus admin access before switching Production.

**Why:** the user explicitly selected the same Firebase project used by Preview for the live website.

For Firebase signup verification, do not persist plaintext passwords to recover a lost browser session. Allow rate-limited email-only resend for unverified Firebase accounts and allow the single-use, short-lived email code to complete verification without an active session; keep responses generic to avoid revealing account existence.

**Why:** a user can lose Firebase's client session while still controlling the signup email; requiring a password just to resend or confirm the code blocks legitimate account recovery.

**How to apply:** Keep code verification bound to the normalized account email and Firebase UID, enforce per-IP/per-email send limits and bounded code attempts, and require a fresh sign-in after sessionless confirmation.

Use a separately named Firebase Auth app for installed PWA/TWA mode so its local login starts signed out and remains independent from the same-origin browser session. Keep account records server-side under the Firebase UID so signing into the same account in either surface returns the same profile data. Sign out a device-local session after seven days without user activity, including after a long-closed app is reopened. Use the shared authenticated fetch helper for manual requests to Firebase-protected routes; cookie credentials alone do not authenticate these routes.

**Why:** the user wants an installed app to start clean without signing out their browser, a seven-day inactivity timeout, and account pages to use the same account data after sign-in; a missing bearer token caused Notifications to report a false expired session.

**How to apply:** Select the Firebase app based on installed display mode for every client auth access, namespace the idle timestamp by auth app and UID, and attach/refresh the Firebase ID token for manual authenticated API calls.
