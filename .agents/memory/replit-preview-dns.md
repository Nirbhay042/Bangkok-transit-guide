---
name: Replit preview DNS failures
description: Diagnosing a Replit development URL that fails to resolve from the user's computer.
---

When a Replit Preview URL fails with a DNS error, check the app workflow and compare the computer's default DNS lookup with a public resolver before changing application code. If the configured resolver refuses the hostname but a public resolver answers, changing the active network's DNS can restore Preview.

**Why:** The Bangkok guide workflow and port were healthy, while Windows' configured resolver returned “Query refused” and Cloudflare DNS resolved the same development hostname; switching DNS restored Preview.

**How to apply:** Ask for `nslookup <development-host>` and compare it with `nslookup <development-host> 1.1.1.1`. If only the public resolver succeeds, guide the user to correct the computer/network DNS; do not repeatedly restart the app.
