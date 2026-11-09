---
name: Privacy-first website analytics
description: User-approved privacy limits for Bangkok Transit Guide analytics.
---

Usage analytics for this project must be opt-in. Store only hashed random visitor/session identifiers, allowlisted page and feature keys, coarse device/browser/source categories, and session duration. Do not collect account IDs, emails, search text, precise location, raw referrer URLs, raw user-agent strings, passwords, or password-change history. Retain records for no more than 90 days. Provide an easy opt-out and deletion request.

**Why:** The user approved privacy-limited analytics for the admin dashboard and explicitly asked that passwords not be captured or exposed.

**How to apply:** Any analytics or reporting changes should preserve consent, aggregate anonymous data, keep the privacy policy accurate, and never connect browsing events to user accounts.

Browser speed/reliability measurements require a separate explicit opt-in; existing counts-only analytics consent is not permission to collect them. Keep performance samples unlinked to visitor/session/account identifiers, and exclude raw URLs, error messages and stack traces.

**Why:** The requested advanced monitoring includes browser performance, but expanding the earlier counts-only agreement silently would change what users agreed to share.

**How to apply:** Explain performance collection separately in consent and privacy copy; keep only approved page categories, coarse device categories and bounded metric/counter values, with the same 90-day retention limit.
