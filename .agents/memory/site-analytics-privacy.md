---
name: Privacy-first website analytics
description: User-approved privacy limits for Bangkok Transit Guide analytics.
---

Usage analytics for this project must be opt-in. Store only hashed random visitor/session identifiers, allowlisted page, feature and link categories, active page/session duration, coarse device/browser/source categories, and country code. On Replit, derive country only from its `X-Country-Code` request header; if missing or invalid, show country as unavailable. Never store or send raw IP addresses to another service, and do not collect city, region, coordinates, account IDs, emails, search text, raw referrer URLs, raw user-agent strings, passwords, or password-change history. Retain records for no more than 90 days. Provide an easy opt-out and deletion request.

**Why:** The user approved privacy-limited analytics for the admin dashboard, asked for country only (not exact location), and explicitly said passwords must not be captured or exposed.

**How to apply:** Any analytics or reporting changes should preserve consent, aggregate anonymous data, use only a trusted platform-provided country code, keep the privacy policy accurate, and never connect browsing events to user accounts.

Browser speed/reliability measurements require a separate explicit opt-in; existing counts-only analytics consent is not permission to collect them. Keep performance samples unlinked to visitor/session/account identifiers, and exclude raw URLs, error messages and stack traces.

**Why:** The requested advanced monitoring includes browser performance, but expanding the earlier counts-only agreement silently would change what users agreed to share.

**How to apply:** Explain performance collection separately in consent and privacy copy; keep only approved page categories, coarse device categories and bounded metric/counter values, with the same 90-day retention limit.
