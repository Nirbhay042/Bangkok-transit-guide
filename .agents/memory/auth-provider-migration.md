---
name: Bangkok guide auth migration
description: The chosen authentication and email providers, and the account-continuity requirement.
---

Use Firebase Authentication for sign-in, signup, optional Google OAuth, email verification, and password recovery. Send Firebase-generated secure action links through the connected Resend integration. Preserve existing user-linked app data and admin/moderator access; if old password credentials cannot be transferred safely, require a password reset rather than losing the account.

**Why:** the user chose Firebase and Resend after Clerk's managed password rules blocked their requested policy.

**How to apply:** Treat provider replacement as a staged migration. Keep live authentication unchanged until Firebase configuration is complete, account-ID mapping is verified, and staging sign-in plus admin access pass.
