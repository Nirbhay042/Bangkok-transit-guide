# Phase 3: AI, automation, and intelligent admin readiness

This document tracks the scope of the Phase 3 brief. Several bounded admin
capabilities are implemented, including a read-only AI assistant, aggregate
security signals, durable alert history, custom reports, and approval records.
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
  and evaluated when the security snapshot is requested.
- **Durable alert history and acknowledgement:** threshold and aggregate security
  alerts are stored in admin settings, deduplicated while active, marked resolved
  when the signal clears, and retained up to 100 records. Admins can acknowledge
  an alert; acknowledgement and email retry actions are audited.
- **Admin alert email delivery:** a newly triggered alert is sent through the
  connected Resend integration to configured admins when the running environment
  is production and has a sender configured. Failed or unconfigured delivery can
  be retried by an admin. Delivery happens when an alert snapshot is evaluated,
  not continuously in the background.
- **Email delivery test:** production admins can explicitly confirm one test
  email to the configured admin list; the UI reports provider acceptance and
  asks admins to verify inbox receipt. The sender address is configured, but
  on 2026-11-10 Resend rejected a one-time test with a 403 validation error and
  reported no matching sender domain. No message was delivered.
- **Aggregate security signals:** compares combined HTTP 401/403, admin-route
  401/403, 429, 404, and 5xx counts across consecutive 24-hour windows.
  Endpoint templates and counts may be shown to admins, but IPs, user
  identities, request bodies, and account-level login events are not collected
  or inferred. Signals are heuristics for review, not proof of an attack or
  automatic blocking.
- **Custom AI reports:** an admin can request a 7-, 30-, or 90-day report over
  anonymous/opt-in traffic totals, top page keys, feature counts, and aggregated
  API health. The response is bounded, validated, advisory, rate-limited, and
  downloadable as JSON; it is not automatically shared.
- **Approval workflow ledger and bounded action:** admins can submit a proposed
  change for one or more sequential approvals. Each reviewer must be a different
  configured admin from the requester and previous reviewers. A typed,
  validated alert-threshold update is applied atomically with the final
  approval; free-text-only requests remain records. No workflow publishes,
  restores data, or rolls back automatically.
- **Published-content SEO drafts:** an admin can request title, meta description,
  alt-text, readability, topic, and internal-link ideas for a published CMS
  article. The endpoint sends only that public page's bounded text, removes
  contact-like values, validates the model output, and never applies changes.
- **Safe automation configuration:** admins can save up to 20 disabled-by-default
  daily/weekly health snapshot or SEO metadata audit schedules, plus daily,
  weekly, or 30-day analytics reports. They can enable schedules, run them
  manually, and review the latest 50 results. Changes are admin-only and
  audited. Health snapshots update alert state and may send production admin
  email on a newly triggered signal; SEO audits and analytics reports do not
  modify content.
- **Scheduled automation worker:** the API build now also produces a one-shot
  worker that validates its database identity, uses a PostgreSQL advisory lock
  to avoid overlapping workers, runs due allowlisted checks, persists
  success/failure history, and writes admin audit events. It can be invoked with
  `pnpm --filter @workspace/api-server run worker:admin-automations`.
- **Scheduled alert checks:** each worker invocation evaluates and records the
  aggregate security snapshot; each due `health_snapshot` task also evaluates
  the operational health data. Email delivery runs only for new alert
  transitions and only when the worker is running in production with mail
  configuration.
- **Scheduled analytics reports:** admins can schedule an aggregate report
  daily, weekly, or every 30 days. It summarizes only consented anonymous
  visitors, sessions, top page/feature counts, and aggregated API totals; run
  history stores a bounded text summary and does not email or expose raw
  activity.
- **Scheduled deployment setup guide:** documented the production command,
  build command, hourly cadence, Bangkok timezone, and database boundary.
- **Automation execution boundary:** schedules still require a separate Replit
  Scheduled Deployment configured with that worker command. The web server does
  not run schedules in-process, and the scheduled deployment was not configured
  or activated by this code change.
- **Admin UI:** new AI assistant section in the existing admin console with
  suggested questions, health signals, loading/error states, and safety notes.
- **Verification:** unit coverage for scoring and question limits; API and web
  typechecks/builds are required before release.

## Not implemented or only partially covered

1. **AI assistant and reports:** the assistant uses a fixed aggregate snapshot,
   and custom reports use a bounded set of anonymous metrics. There is no general
   module search, audit-log search, SQL generation/execution, persistent
   conversations, PDF/Excel report export, or scheduled report sharing.
2. **Scheduled/event automation:** three allowlisted read-only checks and a
   one-shot advisory-locked worker exist, but no durable job queue, automatic
   scheduler until the Replit Scheduled Deployment is configured, retry policy,
   backup/link-check job, or new-user/payment/SSL/storage event automation is
   active.
3. **Health analysis:** no full browser audit, broken-link crawler, historical
   health score history, deployment-wide resource analysis, or AI root-cause
   diagnosis. Core Web Vitals remain sparse unless visitors separately consent.
4. **Traffic/behavior analysis:** only a simple 30-day linear visitor trend is
   available. No navigation-path analysis, conversion/churn models, or user
   segmentation; existing privacy limits remain in force.
5. **Security intelligence:** aggregate 401/403 and 429 volume comparisons are
   available, but there is no provider login-risk feed, IP reputation, bot
   classification, device/session risk scoring, or automated blocking. Existing
   server error and Replit Monitoring data are not a threat-detection system.
6. **SEO/content intelligence:** AI suggestions cover published CMS articles
   only. There is no Search Console/keyword-volume or competitor connection,
   duplicate-content scan, full-site alt-text/content crawler, scheduled SEO
   report, or automatic meta editing. The existing build-time SEO audit remains
   deterministic and separate.
7. **Alerts:** new threshold/security alerts have durable history,
   acknowledgement, optional Resend delivery, and a confirmed test-send control.
   Real delivery is not yet verified: production needs a verified
   `AUTH_EMAIL_FROM`, a configured Scheduled Deployment, and an inbox receipt
   check. The production test currently fails because Resend has no matching
   sender domain configured. There is no SMS, push, webhook, or automatic
   escalation.
8. **Prediction:** a low/medium-confidence trend projection is available for
   opt-in visitor counts only. No resource, storage, bandwidth, user-growth, or
   revenue forecasts; there is not enough validated history for reliable
   predictions in those areas.
9. **Workflow management:** sequential approvals can apply one allowlisted
   alert-threshold update. There is no general workflow engine, task
   assignment, SLA timer, escalation, rollback, or integration with
   deployment/publishing actions.
10. **Financial intelligence:** not applicable until a payment/revenue provider
    and data source are connected.
11. **Customization:** no custom KPI/report builder, drag-and-drop dashboard,
    saved layouts, or user themes.
12. **Advanced data search/reporting:** no cross-module natural-language search,
    generated chart/PDF/Excel reports, or scheduled sharing.
13. **Resource optimization:** no automated unused-resource/index/image scans or
    applied optimization changes. Suggestions must remain separate from changes.
14. **Governance:** approval records are limited to configured admin accounts;
    there are no custom staff roles, emergency access flow, or admin session
    risk monitor.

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
- Durable schedules and continuous alert evaluation require a separately
  configured Scheduled Deployment. Replit's Publishing UI requires the project
  owner to add that deployment; it cannot be activated by this code change.
  Provider-based login-risk feeds and additional delivery channels require
  their own integration and must be staged and tested before production
  activation.
