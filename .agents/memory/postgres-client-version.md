---
name: PostgreSQL client versions
description: Selecting matching PostgreSQL client tools for database migrations from this Replit workspace.
---

When the target Neon server uses a major version newer than the workspace's pinned PostgreSQL client, use a temporary Nix shell with PostgreSQL client tools matching the target. Do not change the app's pinned system toolchain solely for a one-time database import.

**Why:** the workspace's pinned stable Nix channel may not include the newest PostgreSQL client, and an older `pg_restore` can reject a newer server.

**How to apply:** check both the source and target server versions before moving data; use a matching or newer `pg_dump`/`pg_restore` client and keep credentials out of shell history and project files.
