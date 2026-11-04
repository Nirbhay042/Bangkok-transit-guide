---
name: Mobile performance measurement
description: How to interpret mobile performance checks when PageSpeed access is quota-limited.
---

Treat PageSpeed Insights limits as separate from Google Search Console limits. A PageSpeed API 429 does not imply or consume Search Console quota.

**Why:** External PageSpeed checks can be quota-limited even when Search Console is still available, and local browser runs do not represent real-user field data.

**How to apply:** If PageSpeed is unavailable, use one fresh-cache mobile Chromium lab run and label the result as a lab measurement, not CrUX or field performance. Never run load tests against production; use an isolated staging deployment and database.
