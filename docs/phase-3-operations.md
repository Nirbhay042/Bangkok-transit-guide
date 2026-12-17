# Phase 3 production operations

## Scheduled worker deployment

The API and website stay on their current autoscale deployment. Add a **second**
Scheduled Deployment from the Publishing tool; do not change the existing
website/API deployment type.

Use:

- Build command: `pnpm --filter @workspace/api-server run build`
- Run command: `pnpm --filter @workspace/api-server run worker:admin-automations`
- Schedule: `0 * * * *`
- Time zone: `Asia/Bangkok`
- Environment: production, using `NEON_PRODUCTION_DATABASE_URL`

Do not use the Replit-managed `DATABASE_URL` as an app runtime fallback, or copy
production secrets into staging. The worker validates the database identity at startup and uses a
PostgreSQL advisory lock to avoid overlapping runs. Each invocation evaluates
the aggregate security snapshot; enabled daily/weekly health and SEO schedules
are also run when due. Health/security results are read-only except for durable
alert and run-history records. New production alerts can email configured admins.

The app's admin automation page still controls which daily/weekly checks are
enabled. Analytics reports additionally support a 30-day interval. New
schedules start disabled and must be enabled by an administrator after review.
Reports contain only opt-in anonymous aggregates and are stored as bounded run
summaries; they do not send email.

## Alert-email delivery check

Configure a verified sender address as the production `AUTH_EMAIL_FROM`
environment variable. Keep the existing production `ADMIN_EMAILS` recipient
list restricted to authorized administrators. The admin Phase 3 page has a
rate-limited **Send test email** button; it sends one test message to that
configured list only after a browser confirmation. A successful response means
Resend accepted the email request; check the admin inboxes to verify receipt.
The current sender address is set, but the connected Resend account has no
matching verified domain; its last test returned a 403 validation error and
sent no email. Verify that sender domain before retrying.

## Approval-bound operation

Approval workflows can now carry one validated action: update alert thresholds.
The submitted threshold values are shown to reviewers and are written only in
the same transaction that records the final distinct-admin approval. A rejected
or pending workflow does not change settings. Other free-text requests remain
review records and are not executed.

## Security signal limits

The security snapshot compares aggregate 401/403, admin-route 401/403, HTTP 429,
HTTP 404, and HTTP 5xx counts between adjacent 24-hour windows. It can create
durable alerts for significant increases. It does not use raw IPs or user
identities, and it does not block accounts or traffic. These are review signals,
not threat attribution.
