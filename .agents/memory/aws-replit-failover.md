---
name: Oracle Cloud production hosting
description: The user's hosting preference for Oracle Cloud production with Replit used for development only.
---

Use Oracle Cloud as the production host while keeping Neon for PostgreSQL and Cloudflare R2 for object storage. Replit is for coding, debugging, and agent-assisted changes only; do not treat Replit hosting as production or standby.

The domain's DNS is managed at Wix. Keep the current domain serving the existing production site until Oracle is deployed and tested, then ask before changing DNS.

**Why:** the user explicitly chose Oracle hosting so the site continues after the Replit subscription ends, and said to keep Replit only for future agent-assisted debugging and changes.

**How to apply:** deploy the website and API to OCI while keeping the existing Neon and Cloudflare R2 connections. Use Replit as the development workspace only. Do not change Wix DNS until the Oracle deployment passes production-like checks and the user approves the cutover.
