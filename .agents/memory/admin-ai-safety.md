---
name: Admin AI safety
description: Safety boundaries for AI analysis and automation in the Bangkok Transit Guide admin system.
---

The admin AI may explain bounded, privacy-limited aggregates, but must not execute arbitrary SQL, commands, deployments, financial operations, account changes, or destructive actions. Keep AI recommendations separate from actual system changes; require explicit human approval and appropriate backup/testing before an operational change.

Do not send passwords, secrets, raw IP addresses, account-linked browsing histories, emails, or search text to the assistant. Prefer optional anonymous aggregate analytics and fixed, server-prepared monitoring summaries.

**Why:** the Phase 3 admin-system brief explicitly requires human approval for sensitive actions and says AI suggestions must remain separate from applied changes.

**How to apply:** when adding AI assistant, reporting, alerting, or automation features to this admin system, enforce permissions server-side and provide only the minimum aggregate data needed for the requested explanation.

Scheduled admin checks must run as a separate one-shot worker, not as an in-process web-server timer. Use a database advisory lock to prevent overlapping workers, validate the selected database identity before running, and keep scheduled tasks read-only unless a separately reviewed approval path is added.

**Why:** the API may restart or scale across instances; an in-process timer can miss work or run it more than once. A separate Replit Scheduled Deployment gives durable invocation while the database lock guards concurrent starts.

**How to apply:** configure the scheduled deployment only after verifying its environment and database; keep the worker command separate from the public API service.

Aggregate security alerts use status-code volume changes only; they are review signals, not proof of attacks. Only the explicitly typed, validated alert-threshold action may apply after every distinct-admin approval; free-text requests remain records, and no workflow publishes or performs destructive operations.

**Why:** this project does not have a configured identity-provider risk feed or IP reputation source, and unstructured approval text must not be interpreted as executable instructions.

**How to apply:** keep security reports aggregate and explicitly limited; require a separate reviewed implementation after approvals before deployment or destructive changes. Expand the allowlist only with a validated typed action and idempotent, auditable application path.
