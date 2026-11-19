---
name: Bangkok guide auth migration
description: The chosen authentication and email providers, and the account-continuity requirement.
---

Use Firebase Authentication for sign-in, signup, optional Google OAuth, and password storage. Send time-limited, single-use email verification and password-reset codes using this Repl's project-specific `RESEND_API_KEY`, not a shared Replit Resend connector; update verification/password state with Firebase Admin. Preserve existing user-linked app data and admin/moderator access; if old password credentials cannot be transferred safely, require a password reset rather than losing the account.

**Why:** the user chose Firebase and Resend after Clerk's managed password rules blocked their requested policy, and chose to isolate the new Resend key to Bangkok Transit Guide because the shared connector lists multiple apps.

**How to apply:** Keep other apps' shared connector settings unchanged and store the sender key only in this Repl's Secrets. Treat provider replacement as a staged migration: Firebase is for development/Preview until Firebase configuration, account-ID mapping, and staging sign-in plus admin access are verified; keep production on Clerk until that cutover is explicitly approved.
