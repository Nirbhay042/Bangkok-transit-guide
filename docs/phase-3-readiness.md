# Phase 3: AI, automation, and intelligent admin readiness

This document tracks the scope of the Phase 3 brief. The first implementation
adds a bounded, read-only admin assistant and a rule-based operational health
snapshot. It does **not** mean the full Phase 3 specification is complete.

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
  and unresolved incidents seen in the last 7 days. Missing samples are marked
  as no data and lower the score. Limitations are shown in the UI.
- **Admin UI:** new AI assistant section in the existing admin console with
  suggested questions, health signals, loading/error states, and safety notes.
- **Verification:** unit coverage for scoring and question limits; API and web
  typechecks/builds are required before release.

## Not implemented or only partially covered

1. **AI assistant:** natural-language answers only use the supplied fixed
   aggregate snapshot; no general module search, audit-log search, SQL
   generation/execution, persistent conversations, custom reports, or scheduled
   daily reports.
2. **Scheduled/event automation:** no durable job queue, scheduler, rule builder,
   retry history, backup/SEO/link-check jobs, or new-user/payment/SSL/storage
   event automation. A process-local timer would not provide reliable scheduled
   execution across deploys or restarts.
3. **Health analysis:** no browser-level audit, broken-link crawler, historical
   health trends, deployment-wide resource analysis, or AI root-cause diagnosis.
4. **Traffic/behavior analysis:** no forecasts, navigation-path analysis,
   conversion/churn models, or user segmentation. Existing privacy limits remain
   in force.
5. **Security intelligence:** no provider login-risk feed, IP reputation,
   bot classification, risk scoring, or automated blocking. Existing server
   error and Replit Monitoring data are not a threat-detection system.
6. **SEO/content intelligence:** no AI content audit, keyword research,
   competitor data, duplicate-content scan, or automated meta editing.
7. **Alerts:** existing configured server-error email alerts and platform
   monitoring remain separate. This pass does not add configurable thresholds,
   SMS, push, webhook channels, escalation, or acknowledgement workflows.
8. **Prediction:** no traffic, resource, storage, bandwidth, growth, or revenue
   forecasts; there is not enough validated historical data for reliable
   predictions.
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
