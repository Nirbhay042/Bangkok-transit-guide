---
name: Public catalog protection
description: The anti-scraping trade-off for traveler-facing catalogues and route data.
---

Keep traveler-facing catalogue pages public and indexable. Prefer persistent per-IP API throttles over login or challenge gates. API throttles do not protect data already shipped in static frontend bundles or generated HTML; materially limiting those requires moving data behind controlled endpoints or adding edge/WAF rules.

**Why:** the user chose public browsing with throttling instead of a challenge or login wall.

**How to apply:** preserve public page access and SEO. Be explicit that API limits only slow requests reaching the API; do not claim they prevent extraction from client bundles or static pages.
