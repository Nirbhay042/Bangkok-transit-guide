---
name: Load-test environment
description: Replit staging and safe load-testing constraints for this project.
---

Replit does not provide a separate staging deployment environment inside the same app. Its Preview is a temporary development instance and is not suitable for rigorous load testing. Use a separate, isolated Replit project/deployment with its own database for staging benchmarks; never stress the public production deployment as a substitute.

**Why:** Replit's official deployment documentation distinguishes temporary Preview from stable published infrastructure, and this project has a public Autoscale deployment.

**How to apply:** Before running a staging load test, confirm a separate staging URL and isolated database exist. Keep the benchmark read-only, bounded, and explicitly blocked from the production host.
