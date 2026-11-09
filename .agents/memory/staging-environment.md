---
name: Staging environment
description: The user's chosen isolation boundary for testing this product.
---

The user chose a separate Replit project with an external PostgreSQL database for staging. Do not reuse the production database or run destructive staging checks against production. Keep durable scheduled automation unenabled until the separate staging database and a reliable job runner are configured.

**Why:** the user explicitly selected a separate project and external PostgreSQL setup, and production data must remain isolated from staging work.

**How to apply:** before adding migrations, resets, scheduled jobs, or automated recovery, verify that the staging project has its own database URL and that the execution service does not fall back to production.
