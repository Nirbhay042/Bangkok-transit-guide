---
name: Admin AI safety
description: Safety boundaries for AI analysis and automation in the Bangkok Transit Guide admin system.
---

The admin AI may explain bounded, privacy-limited aggregates, but must not execute arbitrary SQL, commands, deployments, financial operations, account changes, or destructive actions. Keep AI recommendations separate from actual system changes; require explicit human approval and appropriate backup/testing before an operational change.

Do not send passwords, secrets, raw IP addresses, account-linked browsing histories, emails, or search text to the assistant. Prefer optional anonymous aggregate analytics and fixed, server-prepared monitoring summaries.

**Why:** the Phase 3 admin-system brief explicitly requires human approval for sensitive actions and says AI suggestions must remain separate from applied changes.

**How to apply:** when adding AI assistant, reporting, alerting, or automation features to this admin system, enforce permissions server-side and provide only the minimum aggregate data needed for the requested explanation.
