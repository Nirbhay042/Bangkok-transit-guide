---
name: AWS and Replit failover
description: The user's hosting preference for an AWS migration and Replit backup.
---

Keep the published Replit deployment active as a standby when AWS becomes the primary host. The user wants both manual and automatic failover, but selected a free-only setup.

The domain's DNS is managed at Wix.

**Why:** the user explicitly asked not to remove Replit hosting and requested that the site remain available on Replit if AWS goes down; they chose free-only handling for failover costs.

**How to apply:** preserve the Replit deployment and a separately tested backup hostname. Use Wix for manual DNS fallback. A free Cloudflare Worker proxy is only a candidate for automatic routing and would require moving authoritative DNS/proxying after copying and checking all existing records; get explicit approval before changing Wix nameservers. Do not enable paid DNS/load-balancer failover. Never treat the legacy `bangkoktransitguide.replit.app` URL as a backup without fixing and testing its canonical redirect.
