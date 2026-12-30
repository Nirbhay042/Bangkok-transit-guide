# AWS hosting and migration notes

## Lambda backend for Amplify

For the current Amplify static site, use [LAMBDA.md](./LAMBDA.md) to add the API on Lambda without replacing the existing Replit server or the portable container option below. The Lambda adapter, scheduled-job handler, and chunked R2 upload path are in the repository, but this workspace has not created or deployed AWS resources or added Amplify rewrites.

## Portable deployment shape

The whole website is packaged as one Node.js 24 container. Express serves the existing Vite build and `/api` routes from the same origin. Docker Compose can also run the scheduled admin-automation worker as a separate container from the same image. This keeps the app portable to EC2 or another Docker host without changing frontend routes or API paths.

Neon PostgreSQL, Firebase Authentication, Cloudflare R2, Resend, Razorpay, Google Search Console, and the current AI providers remain external services. The app keeps its current public URL paths, including `/api`, so Google OAuth callback and Razorpay webhook paths do not need to change when the current domain is pointed to the container.

## Current readiness

- The production image built successfully in this workspace and includes the full static site plus API.
- The image health check uses `/api/healthz`; the API validates its configured database identity before it starts.
- Compose now supports an isolated `APP_ENV=staging` target as well as `APP_ENV=production`. Start only the `web` service during initial staging checks; the automation worker is behind the `scheduled` profile.
- `runtime.env.example` is a placeholder-only staging template. It does not contain real credentials and must not be deployed as-is.
- No AWS account, AWS resources, DNS records, production database, payment settings, or live user data were changed.

## Replit standby and failover

Keep the published Replit deployment active when AWS becomes the primary host. Do not delete its deployment or disconnect its domain as part of the AWS cutover.

- Use a separate Replit backup hostname, such as `backup.bangkoktransitguide.com`, and test it before relying on it. The existing `bangkoktransitguide.replit.app` host intentionally redirects to the canonical `.com` domain, so it is not a dependable backup URL after that domain points to AWS.
- Configure the backup hostname in Replit, Firebase's authorized domains, and the API's `ALLOWED_ORIGINS`. Keep the same `SESSION_SECRET` and point both hosts to the same production Neon, Firebase, and R2 services after staging verification.
- Deploy and verify each release on both hosts. Run the scheduled admin-automation worker on only the active host.
- Wix currently manages the domain's DNS. For the no-extra-routing-service fallback, manually switch the canonical DNS record to Replit if AWS is down; keep the backup hostname available while the DNS update propagates.
- A Cloudflare Worker-based automatic proxy is a possible free-tier path if the domain's authoritative DNS and proxy traffic are moved to Cloudflare. Cloudflare currently lists Workers Free at 100,000 requests per day and 10 ms CPU per invocation; its Load Balancing product is an add-on.
- Moving DNS providers requires copying and checking all existing records first, including mail and verification records. Do not change Wix nameservers or claim automatic failover is enabled until that migration and staging tests are explicitly approved and completed.
- Before relying on an automatic proxy, test auth cookies, public pages, API writes, payment callbacks, and large streamed uploads. Keep manual Wix DNS switching as the fallback.

## Measured app size

- Web output: about 217 MiB across 17,469 files, including static SEO pages.
- API bundle: about 21 MiB.
- Production API dependency package: about 202 MiB before adding the web output and Node base image.
- Built portable Docker image: about 598 MB.
- Production Neon database: about 13 MB of database data; storage stays on Neon.

The web bundle is within Amplify's published build-artifact limit, but static hosting would require separate API hosting and cross-origin/OAuth/payment routing setup. This container-first layout keeps those paths on one origin and avoids changing the current frontend behavior.

## AWS option and cost

The portable image can run on an AWS Lightsail container service in `ap-southeast-1` (Singapore), near the production Neon project. The Small plan is listed at $15/month and provides 0.5 shared vCPU, 1 GB RAM, and 500 GB monthly transfer. The web and worker containers share one service plan. AWS bills for the service; this is not a free hosting setup.

Do not create or deploy the service until the AWS account is connected and the monthly spend is approved. This workspace currently has no AWS hosting credentials or AWS CLI access; its AWS integration is for Cognito, not Lightsail or Amplify hosting.

## Runtime settings

Copy `runtime.env.example` to a private `.env` file, then replace every placeholder using an isolated staging environment. Do not commit `.env`, paste credentials into chat, or use production credentials for staging. The file lists the complete build-time and runtime configuration expected by Compose. Validate its syntax without printing values:

```sh
docker compose --env-file .env config --quiet
```

Build and start only the site and API in staging:

```sh
docker compose --env-file .env build web
docker compose --env-file .env up -d web
docker compose --env-file .env ps
```

Check the site at the temporary hostname and `GET /api/healthz`. Before enabling the scheduled worker, verify the isolated staging database and worker configuration. To run it after that check:

```sh
docker compose --env-file .env --profile scheduled up -d
```

For production, use a separate protected runtime secret store, set `APP_ENV=production`, provide only the production Neon URL, and complete the checklist below. Keep the existing `SESSION_SECRET` value when moving the same data so encrypted Search Console tokens remain readable. Google Maps and Mapbox browser keys are optional at image build time, but should be configured if those map providers are used.

Put backend credentials in the host's secret manager, not in Git or a checked-in `.env` file. Required runtime settings include:

- Neon: `NEON_PRODUCTION_DATABASE_URL`
- Firebase Admin: `FIREBASE_SERVICE_ACCOUNT_JSON`
- Session encryption: `SESSION_SECRET` (keep the existing value to preserve stored Search Console token encryption)
- Cloudflare R2 and monitoring: `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_PREFIXES`, `CLOUDFLARE_API_TOKEN`
- Email: `RESEND_API_KEY`, `AUTH_EMAIL_FROM`
- Payments: `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- Search Console: `GOOGLE_SEARCH_CONSOLE_CLIENT_ID`, `GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET`
- AI: `GOOGLE_GEMINI_API_KEY`, `AI_INTEGRATIONS_OPENAI_BASE_URL`, `AI_INTEGRATIONS_OPENAI_API_KEY`
- Map/search and optional route services: `GEOAPIFY_API_KEY`, `MOTIS_BASE_URL`, `VALHALLA_BASE_URL`
- Origin checks: `ALLOWED_ORIGINS` for any temporary hostname used before the canonical domain is cut over

The OpenAI integration variables are currently provisioned by Replit AI Integrations. Replit's public documentation does not confirm that this proxy is supported from an AWS-hosted application. Keep the AI features on the pre-cutover verification checklist; do not switch the public domain until those endpoints have been tested from the AWS container.

## Manual setup on an existing EC2 instance

The AWS account is not connected to this workspace, so instance architecture, operating system, storage, and network rules have not been inspected. From the instance's own terminal or an approved Session Manager session:

```sh
uname -m
docker --version
docker compose version
```

The image built in this workspace is `linux/amd64`. If `uname -m` reports `aarch64`, build the image for `linux/arm64` on a compatible build host before deploying it. Do not try to run an amd64-only image on an ARM instance.

Get the repository onto the instance using your normal private GitHub access method. Do not copy an SSH private key into the repository or the app container. Place staging configuration in a protected `.env` file on the instance, then run:

```sh
chmod 600 .env
docker compose --env-file .env config --quiet
docker compose --env-file .env build web
docker compose --env-file .env up -d web
docker compose --env-file .env ps
curl --fail http://127.0.0.1:8080/api/healthz
```

Put an HTTPS reverse proxy or load balancer in front of port 8080 before testing Firebase sign-in, Razorpay, or Google OAuth. Keep port 8080 private to the instance/proxy; do not expose the app over plain HTTP to the public internet. After staging checks, the scheduled worker can be started with:

```sh
docker compose --env-file .env --profile scheduled up -d
```

## Required external setup before cutover

1. Prepare an AWS Docker host and decide its compute and network costs first. This repository does not create AWS resources.
2. Store server credentials in an AWS-side secret store or protected instance environment; keep browser `VITE_*` values in the build configuration because Vite embeds them in public files.
3. Use a separate staging database and staging Firebase project/domain. Configure `ALLOWED_ORIGINS` for the temporary hostname.
4. Verify that the OpenAI-compatible AI endpoint and required models work from AWS. The current Replit-managed AI proxy has not been verified outside Replit; a successful container build does not prove AI features work there.
5. Configure the temporary hostname in Firebase Authentication, Razorpay test webhooks, and the Google Search Console OAuth client. Keep payment credentials in test mode.
6. Test sign-in, public and protected pages, admin hotel edits, map providers, uploads and downloads, payment sandbox, email, OAuth, AI endpoints, API health, and the scheduled worker against staging data.
7. Only after those checks pass, configure the production host with production secrets and approve the public DNS change separately.

## Safe launch sequence

1. Build and run the container against an isolated staging database and a temporary hostname.
2. Complete all tests in the external setup checklist; investigate any failed integration before proceeding.
3. Confirm the host health check passes and scheduled jobs use only the intended database.
4. Review the production secret set and confirm the configured Neon endpoint is the production project.
5. Approve and perform the production-domain DNS change separately.

Production database writes, payment live-mode changes, and domain/DNS cutover are not part of a staging deployment.
