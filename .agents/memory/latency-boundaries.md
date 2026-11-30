---
name: Request-path latency boundaries
description: Tradeoffs for identity reporting freshness and public photo author names.
---

Admin account reports may use a briefly stale directory snapshot, but authorization and security-sensitive account actions must use current identity state.

**Why:** Counts and registration summaries tolerate short reporting lag; allowing the same lag for permissions could preserve access after revocation. A reporting snapshot was preferred over adding a new account read model during latency-only work.

**How to apply:** Keep reporting reuse separate from authentication and authorization. Do not turn a directory cache into an identity security source.

Public photo responses should use the local public display name when a public handle is not immediately available, rather than blocking browsing on the identity provider.

**Why:** Identity-service outages or cold lookups should not prevent loading already-public photos. Preserving photo availability takes precedence over always showing an enriched handle.

**How to apply:** Keep enrichment best-effort, batched and bounded; never expose a full email address or other additional identity fields as a fallback.
