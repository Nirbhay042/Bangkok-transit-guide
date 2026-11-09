# Phase 2: monitoring and control readiness

This is a capability checklist, not a claim that the entire Phase 2 specification is complete. Development changes do not automatically update the published website.

## Available in the admin console

- **Monitoring:** process uptime and starts, process CPU/heap/RSS, reported host resources and container limits, runtime filesystem capacity, database connectivity/probe latency/size/pool/table estimates.
- **API reports:** persisted minute buckets; rolling 24-hour and 30-day totals, response status totals, route latency and daily totals in Bangkok time. Route templates are stored instead of account identifiers or search/query strings.
- **Browser performance:** separately opted-in, sampled FCP/LCP/INP/CLS/TTFB aggregates by approved initial-page and coarse device category; generic reliability counters without raw messages or stacks.
- **Security visibility:** configured controls and integration-presence flags, with explicit limitations. These are not independent security scans or proof of provider health.
- **Sessions:** retrieve active Clerk sessions for an account; explicitly confirm ending an individual session. Ownership is checked server-side, and the current administrator session is protected.
- **Feedback:** private status/priority/internal-note management, self-assignment/unassignment, filtering and pagination. This is anonymous feedback triage, not a two-way support inbox.
- **Reports:** monitoring snapshot CSV/print, browser-performance CSV, and bounded administrator audit CSV exports. Existing analytics/user/content workspaces remain available.

## Full specification status

| Area | Status | Remaining work or boundary |
| --- | --- | --- |
| 1. Website/server/availability | Partial | Current-process health and resources are available. Owner screenshots on Nov 9, 2026 show Replit Cloud Monitoring metrics, no active issues, Monitoring alerts ON, and app uptime email notifications ON; the Publishing screen still labels uptime email notifications “Requires republishing.” Replit monitoring history remains separate from this admin console. Deployment-wide job/queue/cron monitoring is not provided here. |
| 2. Performance | Partial | Browser-reported performance and app API latency are available. Resource waterfalls, image/JavaScript timings, CDN/cache observability and deep query profiling are not implemented. Empty/limited samples are not a passing performance score. |
| 3. API management | Partial | Internal API aggregates and integration configuration presence are available; normal server logs still hold request-level diagnostics. Provider quota/billing health, complete versioned inventory, retry history, webhook administration, key rotation and integration kill switches are not provided by this workspace. Credentials are never shown. |
| 4. Security center | Partial | Existing authorization/origin/rate-limit controls and active-session management remain enforced. Login-risk feeds, MFA/session/password provider settings, IP rules, SSL-expiry probes, malware/WAF detection and a full security-incident workflow are not configured here. API 401/403 counts are not password-failure counts. CSP is explicitly reported as report-only. |
| 5. Error tracking | Partial | Existing grouped backend incidents can be resolved; HTTP status aggregates and sampled generic browser/broken-image counters are available. Raw frontend stacks, broken-link crawling, severity rules and ignored/reopened incident workflows are not complete. |
| 6. Database management | Partial | Connection, size, tables, estimated rows, pool usage, current lock waits, index usage counters, and—when PostgreSQL `pg_stat_statements` is enabled—query fingerprints and timings are available. SQL text is not exposed. Staging-mode connection selection now fails closed unless a separate staging URL and distinct expected database names are configured; startup checks the connected database identity. Growth history, full export/import, migration history and backup/restore controls are not implemented in the admin console. No arbitrary SQL console is exposed. |
| 7. Activity/audit logs | Partial | Existing explicit admin mutations and new session/triage/export actions are audited; CSV export is available. Complete before/after diffs, failure-result auditing and provider login history are not complete. User browsing histories, raw IP addresses and device fingerprints are intentionally not collected. |
| 8. Backup/recovery | Platform-managed; restore drill remains | Owner screenshots on Nov 9, 2026 show scheduled backups ON (kept 7 days) and point-in-time recovery ON (last 7 days) in Database → Production → Settings → Advanced. This app does not operate backups or expose restore controls. A restore still needs testing against a separate staging database. |
| 9. Commerce/payments | Not applicable to this milestone | No payment provider, orders, inventory or billing system is invented. Payment integration was excluded from the requested non-provider work. |
| 10. Support | Partial | Anonymous ratings/comments now have private triage, priority, status, internal notes and assignment. Authenticated ticket conversations, replies, response-time SLAs and a support-staff system are not implemented. |
| 11. Admin/staff | Partial | Existing owner-approved admin authorization and account controls remain unchanged. Custom roles, granular module permissions and delegated staff access are not enabled. |
| 12. Reports | Partial | On-demand monitoring, performance and audit reports are available alongside existing engagement reports. Scheduled report delivery, backup/payment reports and arbitrary custom-date reporting are not complete. |

## Data and operational limits

- To run this code in a separate staging project, configure `APP_ENV=staging`, `STAGING_DATABASE_URL`, `STAGING_DATABASE_NAME`, and `PRODUCTION_DATABASE_NAME` through that project's secret/environment settings. The staging database name must differ from production and match the URL database path and the database identity returned at startup. Staging mode never falls back to the generic `DATABASE_URL`.
- These safeguards prepare the code for an isolated staging deployment; no separate staging project/database has been connected or verified in this workspace, and no restore drill has been performed.

- Optional usage analytics still require consent. Performance/reliability sampling requires an additional explicit opt-in; earlier analytics consent alone does not enable it.
- Performance data is sampled from 20% of opted-in initial-document loads. Collection stops after an in-app navigation; it does not measure SPA soft navigations. Browser support and page lifecycle affect which metrics arrive.
- Performance samples have no visitor/session/account identifiers, full URLs, error messages or stacks. They cannot be attributed to an individual for deletion; future collection can be disabled.
- Monitoring and performance records use a 90-day window. Retention cleanup runs with application activity, not an independently guaranteed scheduler.
- API aggregates may lag by 15 seconds and are best-effort: restarts, database failures or a full bounded buffer can lose samples. Content-Length totals are not total network bandwidth.
- Database row counts are PostgreSQL estimates. Runtime disk is not durable file-storage usage. Process resource figures do not represent the entire deployment.
- Configured integration keys/senders do not prove that billing, quotas, account verification or delivery are working.
- Destructive database import/restore must remain unavailable until permission checks, explicit confirmation and a recoverable backup/restore procedure are established. Replit-managed recovery controls live in the Database tool rather than this app's admin panel.

## Release checks

This pass verified 25 API tests, API and web type checks, the API bundle build, the production web build and SEO audit. The API started after validating the development database identity, and `/api/healthz` returned `{"status":"ok"}`.

Signed-in browser verification confirmed the operational monitoring response, persisted private feedback triage, private feedback access protection, active-session listing/current-session protection, audit CSV contents and 390×844 mobile layouts without page-wide horizontal overflow. No real session was revoked. Its first pass found a numeric query-string validation error in the browser-performance endpoint; the parser was corrected and covered with a real-query-string regression test, and both report SQL queries were verified directly. That corrected endpoint was not given a second full browser pass.

These checks do not prove a real provider session can be revoked, that uptime email alerts have taken effect after the required republish, that the separate staging environment has been provisioned, or that a backup can be restored.

Publish the app through the normal release flow to apply code changes. No database schema change, production restore, permission expansion, provider credential change or publishing was performed as part of this implementation.
