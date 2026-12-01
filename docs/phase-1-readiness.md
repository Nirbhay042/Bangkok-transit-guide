# Phase 1: core admin management readiness

This checklist distinguishes features in the current app from services that
still need configuration or data the app intentionally does not collect. A
development build does not update the published website; publishing is a
separate owner action.

## Implemented in the admin console

- **Overview and analytics:** registered accounts, consented unique visitors,
  today's/7-day/30-day visitors, page views, sessions, average session duration,
  pages per session, returning visitors, bounce rate, new registrations, active
  sessions, daily charts, popular pages, page performance, feature use, traffic
  source categories, device/browser categories, recent anonymous events and
  configurable local dashboard widgets. Date filters cover today, 7/30/90 days
  and custom ranges up to 90 days. CSV, Excel and print/PDF export are available.
- **User administration:** searchable, sortable and paginated Firebase directory;
  account status, email-verification state, registration and last sign-in;
  profile-name edits; Firebase account setup invitations; suspend/restore;
  CSV/Excel export. Firebase does not expose per-device session inspection or
  revocation; suspending an account blocks all devices. Admin deletion requires the
  target's exact email, blocks self/admin deletion, removes private traveler
  records, anonymizes public contributions, and audits the action without
  retaining the deleted account's identity.
- **CMS:** create/edit/archive draft, published and scheduled content; categories,
  tags, image/video references and uploads, metadata, previews and revision
  history.
- **SEO and site operations:** route metadata and completeness checklist,
  no-index controls, sitemap/robots support, redirects and internal CMS-link
  checks; identity, branding, theme, language/timezone, navigation, social links
  and maintenance-mode settings.
- **Notifications and reports:** in-app notices with draft/publish/archive,
  expiry and aggregate read counts; analytics exports and admin audit records.
- **Search Console preparation:** the production property is owner-verified, and
  the submitted public sitemap is successful. The Admin Intelligence screen now
  has an admin-only, read-only Search Console connection and performance report.

## Remaining limits (not safe or possible to label complete)

- Analytics are opt-in, pseudonymous and retained for 90 days. Visitors who
  decline are not counted. Country/state/city reporting, account-linked page
  histories and live traffic-source tracking are not collected.
- User activity shows provider-reported last sign-in and current active sessions;
  it does not keep per-user page history or a full historical login/logout log.
- Passwords and password-change history are never available to admins. Password
  resets use Firebase's email-code recovery flow. Email verification
  status is displayed, but admins cannot override the identity provider's
  verification.
- Subscription/conversion metrics are unavailable because payment integration
  is excluded and no subscription data source is connected.
- Notifications remain in-app only, as requested; no email or push channel is
  configured or sent.
- Search Console reporting is implemented but not connected yet. It requires a
  separate Google OAuth web client, Search Console API enablement, and the
  owner's OAuth authorization. This project has no Replit Search Console
  connector. The app accepts only its own verified URL-prefix property and
  stores OAuth tokens encrypted server-side. It requests the read-only
  `webmasters.readonly` scope; Search Console aggregates may omit low-volume or
  anonymized queries. Search Console reporting is separate from opt-in site
  analytics, whose traffic history beyond 90 days is not retained.
- The listed implementation does not verify external deliverability,
  Search Console ownership, or the published release. Those require owner-side
  provider setup or publish actions.

## Latest change

The analytics KPI row now surfaces weekly/monthly visitor counts, returning
visitors, and bounce rate. Account deletion now removes private traveler data
and anonymizes retained public contributions. Analytics remain consent-limited
estimates, not total unfiltered traffic.

## Search Console connection setup

The owner has already verified the production property and reported a successful
`sitemap.xml` submission. To enable the Admin report:

1. In Google Cloud, enable the Search Console API and create a separate OAuth
   client of type **Web application**; do not reuse the Firebase sign-in client.
2. Add this exact authorized redirect URI:
   `https://bangkoktransitguide.replit.app/api/admin/search-console/callback`
3. Configure the Google OAuth consent screen for the property owner and grant
   only `https://www.googleapis.com/auth/webmasters.readonly`.
4. Save the new client ID and client secret as server-side Replit Secrets:
   `GOOGLE_SEARCH_CONSOLE_CLIENT_ID` and
   `GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET`. Keep the existing server
   `SESSION_SECRET` configured; it derives the encryption key for stored tokens.
5. Publish the code, sign in to the published admin account, open **Admin
   Intelligence → Google Search Console**, and choose **Connect Google Search
   Console**. The Google account must be an owner of the verified property.

No Search Console credentials or live performance data have been added to this
project yet. Do not paste OAuth secrets into chat or frontend code.
