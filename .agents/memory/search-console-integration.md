---
name: Search Console connection
description: Project-specific requirements for connecting Google Search Console to the admin console.
---

Use a dedicated Google OAuth web client for the Search Console API; never reuse the Clerk Google sign-in client. Request only the `webmasters.readonly` scope, restrict access to the verified Bangkok Transit Guide property, and encrypt OAuth tokens server-side.

**Why:** The admin needs aggregate search-performance data, while traveler sign-in and Search Console access are separate permissions. The user has already verified the production property.

**How to apply:** Keep client credentials in server-side Replit Secrets, start account authorization only from the published production admin page, and never expose or send Google tokens or search data to the AI assistant.
