# AWS hosting notes

## Portable deployment shape

This project is packaged as one Node.js 24 container. Express serves the existing Vite build and the `/api` routes from the same origin. A second container in the same Lightsail container service runs the scheduled admin-automation worker. The same image and Compose file can run on Oracle Cloud, MilesWeb, or another Docker host.

Neon PostgreSQL, Firebase Authentication, Cloudflare R2, Resend, Razorpay, Google Search Console, and the current AI providers remain external services. The app keeps its current public URL paths, including `/api`, so Google OAuth callback and Razorpay webhook paths do not need to change when the current domain is pointed to the container.

## Measured app size

- Web output: about 217 MiB across 17,469 files, including static SEO pages.
- API bundle: about 21 MiB.
- Production API dependency package: about 202 MiB before adding the web output and Node base image.
- Built portable Docker image: about 570 MiB.
- Production Neon database: about 13 MB of database data; storage stays on Neon.

The web bundle is within Amplify's published build-artifact limit, but static hosting would require separate API hosting and cross-origin/OAuth/payment routing setup. This container-first layout keeps those paths on one origin and avoids changing the current frontend behavior.

## AWS option and cost

The portable image can run on an AWS Lightsail container service in `ap-southeast-1` (Singapore), near the production Neon project. The Small plan is listed at $15/month and provides 0.5 shared vCPU, 1 GB RAM, and 500 GB monthly transfer. The web and worker containers share one service plan. AWS bills for the service; this is not a free hosting setup.

Do not create or deploy the service until the AWS account is connected and the monthly spend is approved. This workspace currently has no AWS hosting credentials or AWS CLI access; its AWS integration is for Cognito, not Lightsail or Amplify hosting.

## Runtime settings

Build the image with the public Firebase web configuration required by `compose.yaml`. Google Maps and Mapbox browser keys are optional for the build but should be configured for the map features that use them.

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

## Safe launch sequence

1. Build and run the container against an isolated staging database and a temporary hostname.
2. Verify public pages, static route pages, sign-in, hotel editing, maps, payments in test mode, Search Console OAuth, email, media uploads, and AI-assisted tools.
3. Add the temporary hostname to Firebase authorized domains and `ALLOWED_ORIGINS` before testing.
4. Confirm the Lightsail health check is passing and the worker is running without touching production records.
5. Only after the checks pass, approve the production-domain DNS change and switch the runtime database to Neon production.

Production database writes, payment live-mode changes, and domain/DNS cutover are not part of a staging deployment.
