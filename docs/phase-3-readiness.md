# Phase 3: AI, automation, and intelligent admin readiness

This document tracks the scope of the Phase 3 brief. The implemented scope
includes a bounded, read-only admin assistant, rule-based health analysis,
privacy-limited traffic signals, and refresh-time alert threshold evaluations.
It does **not** mean the full Phase 3 specification is complete.

## Delivered in this pass

- **Admin-only AI assistant:** asks about a fixed snapshot of optional anonymous
  analytics, grouped API error metrics, database connectivity, process uptime,
  and unresolved server incidents. User questions are limited to 500 characters
  and rate-limited to 5 requests per minute per administrator.
- **No arbitrary SQL or commands:** the assistant receives prepared aggregate
  data; it cannot call tools, query the database, change settings, deploy, or
  perform financial or destructive actions.
- **Privacy boundary:** no passwords, emails, raw IP addresses, search text,
  individual browsing histories, or account-level activity is sent in the
  analytics snapshot. Analytics are optional and anonymous; counts can be
  incomplete when consent is absent.
- **Operational health snapshot:** a deterministic score and component signals
  cover database availability, aggregated 24-hour API server errors and latency,
  consented 30-day p75 Core Web Vitals, and unresolved incidents seen in the last
  7 days. Missing samples are marked as no data and lower the score.
- **Privacy-limited traffic signals:** a simple seven-day visitor trend projection
  is shown only after 14 active analytics days. It is labeled with its 30-day
  history, active-day count, trend-fit R², and low/medium confidence; it is not a
  seasonal or guaranteed forecast. Current-vs-previous 24-hour visitor, API
  server-error, and HTTP 429 comparisons flag large changes without identifying
  individual visitors.
- **Configurable threshold checks:** admins can save thresholds for API errors,
  latency, visitor increases, and HTTP 429 volume. Rules are disabled by default
  and only evaluated when the dashboard snapshot is requested; this is not an
  email, push, SMS, webhook, or background alert service.
- **Published-content SEO drafts:** an admin can request title, meta description,
  alt-text, readability, topic, and internal-link ideas for a published CMS
  article. The endpoint sends only that public page's bounded text, removes
  contact-like values, validates the model output, and never applies changes.
- **Safe automation configuration:** admins can save up to 20 disabled-by-default
  daily/weekly health snapshot or SEO metadata audit schedules, enable them,
  run them manually, and review the latest 50 results. Changes are admin-only
  and audited. These read-only jobs never send messages or modify content.
- **Scheduled automation worker:** the API build now also produces a one-shot
  worker that validates its database identity, uses a PostgreSQL advisory lock
  to avoid overlapping workers, runs due allowlisted read-only checks, persists
  success/failure history, and writes admin audit events. It can be invoked with
  `pnpm --filter @workspace/api-server run worker:admin-automations`.
- **Automation execution boundary:** schedules still require a separate Replit
  Scheduled Deployment configured with that worker command. The web server does
  not run schedules in-process, and the scheduled deployment was not configured
  or activated by this code change.
- **Admin UI:** new AI assistant section in the existing admin console with
  suggested questions, health signals, loading/error states, and safety notes.
- **Verification:** unit coverage for scoring and question limits; API and web
  typechecks/builds are required before release.

## Not implemented or only partially covered

1. **AI assistant:** natural-language answers only use the supplied fixed
   aggregate snapshot; no general module search, audit-log search, SQL
   generation/execution, persistent conversations, custom reports, or scheduled
   daily reports.
2. **Scheduled/event automation:** basic schedule settings and manual run history
   exist for two read-only checks, but no durable job queue, automatic scheduler,
   worker lock/lease, retry policy, backup/link-check job, or new-user/payment/
   SSL/storage event automation is active. A process-local timer would not
   provide reliable scheduled execution across deploys or restarts.
3. **Health analysis:** no full browser audit, broken-link crawler, historical
   health score history, deployment-wide resource analysis, or AI root-cause
   diagnosis. Core Web Vitals remain sparse unless visitors separately consent.
4. **Traffic/behavior analysis:** only a simple 30-day linear visitor trend is
   available. No navigation-path analysis, conversion/churn models, or user
   segmentation; existing privacy limits remain in force.
5. **Security intelligence:** no provider login-risk feed, IP reputation,
   bot classification, risk scoring, or automated blocking. Existing server
   error and Replit Monitoring data are not a threat-detection system.
6. **SEO/content intelligence:** AI suggestions cover published CMS articles
   only. There is no Search Console/keyword-volume or competitor connection,
   duplicate-content scan, full-site alt-text/content crawler, scheduled SEO
   report, or automatic meta editing. The existing build-time SEO audit remains
   deterministic and separate.
7. **Alerts:** existing configured server-error email alerts and platform
   monitoring remain separate. New threshold rules only evaluate when the
   dashboard refreshes; there is no scheduled delivery, SMS, push, webhook,
   escalation, acknowledgement, or durable alert history.
8. **Prediction:** a low/medium-confidence trend projection is available for
   opt-in visitor counts only. No resource, storage, bandwidth, user-growth, or
   revenue forecasts; there is not enough validated history for reliable
   predictions in those areas.
9. **Workflow management:** no multi-step workflow engine, approvals, task
   assignment, durable retries, or rollback.
10. **Financial intelligence:** not applicable until a payment/revenue provider
    and data source are connected.
11. **Customization:** no custom KPI/report builder, drag-and-drop dashboard,
    saved layouts, or user themes.
12. **Advanced data search/reporting:** no cross-module natural-language search,
    generated chart/PDF/Excel reports, or scheduled sharing.
13. **Resource optimization:** no automated unused-resource/index/image scans or
    applied optimization changes. Suggestions must remain separate from changes.
14. **Governance:** no multi-level approvals, custom staff roles, emergency
    access flow, or admin session risk monitor.

## Release and operating constraints

- AI answers are generated through the existing Replit OpenAI integration and
  consume Replit credits. The assistant output is advisory and must be checked.
- Do not use the assistant as an authorization boundary. Every protected
  endpoint must continue to enforce administrator access on the server.
- Do not send unapproved personal data to an AI provider or expand analytics
  collection for this feature.
- Do not enable destructive automation, automatic account blocking, payments,
  database restore, deployment, or production changes without separate
  safeguards and explicit human approval.
- Durable schedules, event delivery channels, provider integrations, and
  workflow history require separately configured infrastructure and should be
  staged and tested before production activation.
