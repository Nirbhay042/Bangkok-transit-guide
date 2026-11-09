---
name: Admin recovery safety
description: Preconditions for destructive database and recovery controls in the admin console.
---

Database import/restore and other destructive recovery actions require permission checks, explicit confirmation, and a recoverable backup. Do not expose an unrestricted SQL/import/restore control as a substitute.

**Why:** The user's Phase 2 specification explicitly requires extra confirmation, permission checks and recoverable backups for destructive database operations.

**How to apply:** Establish the backup target and recovery procedure first, verify restores in an isolated environment, and keep production actions unavailable until those prerequisites are satisfied.
