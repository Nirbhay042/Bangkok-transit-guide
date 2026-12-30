# AWS Lambda API backend

This package keeps the existing Express API and its `/api` paths. It uses an API Gateway **REST API** with response streaming, because photo and video reads can be larger than buffered Lambda responses. Uploads use authenticated 3 MiB server-mediated chunks; the browser never receives an R2 upload URL.

The Lambda image does not change the current Replit server. Do not point the production domain at AWS until staging checks pass.

## Build and publish the Lambda image

The image uses AWS's Node.js 24 Lambda base image. Build it for the Lambda architecture selected in AWS:

```sh
docker build --platform linux/amd64 -f deploy/aws/Dockerfile.lambda -t bangkok-transit-guide-lambda .
```

Create an ECR repository in the same AWS region as the Lambda function, then tag and push the image using that repository's URI:

```sh
docker tag bangkok-transit-guide-lambda:latest <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/bangkok-transit-guide-lambda:latest
docker push <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/bangkok-transit-guide-lambda:latest
```

## Store runtime settings

Create one AWS Secrets Manager secret whose value is a JSON object. Use the server-side keys from `runtime.env.example`; do not include `VITE_*` browser values. Use an isolated staging database, Firebase project, R2 bucket, payment test credentials, and OAuth client for staging.

Configure this Lambda environment value outside the secret:

- `APP_SECRETS_ARN`: ARN of the secret above

Grant the Lambda execution role `secretsmanager:GetSecretValue` for that one secret. The function reads the JSON into its process environment before loading the database or API modules. It limits each Lambda database pool to one connection.
Set `APP_ENV` inside the JSON secret (`staging` or `production`). The API handler sets `API_ONLY_MODE` itself.

Keep backend credentials out of the image, Git, Amplify build settings, and chat. Keep `VITE_*` browser values in Amplify because Vite embeds them in public static files.

The existing OpenAI-compatible route configuration currently comes from Replit AI Integrations. Verify that its base URL and provider credential work from AWS; do not assume the Replit proxy is available outside Replit.

## Create the Lambda functions

Create the API function from the ECR image. Set its image command to `dist/lambda.handler`, memory to at least 1024 MiB, timeout to 900 seconds, and configure the staging secret ARN. The image also includes `dist/scheduled.handler`; create a second function from the same image and override its command to `dist/scheduled.handler`.

The scheduled function accepts one of these JSON events:

```json
{"task":"admin-automation"}
{"task":"retention"}
{"task":"r2-monitor"}
{"task":"upload-cleanup"}
```

Create EventBridge schedules targeting the scheduled function:

- `admin-automation`: hourly
- `r2-monitor`: every 15 minutes
- `retention`: daily
- `upload-cleanup`: daily

Run the scheduled jobs against the staging database first. Do not run the worker on Replit and AWS at the same time against the same production data.

## Connect API Gateway

Create an API Gateway **REST API** with Lambda proxy integration to the API function. Add `ANY /api` and `ANY /api/{proxy+}` routes. Set the integration response transfer mode to **STREAM**. Add these binary media types so API Gateway preserves chunk bytes:

- `image/jpeg`
- `image/png`
- `image/webp`
- `video/mp4`
- `video/webm`
- `video/quicktime`

Deploy a stage and test `GET /api/healthz` on the API Gateway invoke URL. The handler removes the stage prefix before passing the request to Express.

In Amplify's **Rewrites and redirects**, add a 200 rewrite for `/api/<*>` to the API Gateway invoke URL plus its stage and `/api/<*>` path. Keep the rewrite above the SPA fallback. This keeps API calls on the Amplify site origin. Add that exact Amplify origin to the API secret's `ALLOWED_ORIGINS`.

## Staging verification

Before any domain or production change, verify:

- `/api/healthz` returns healthy and uses the staging Neon database.
- Firebase sign-in, account reads, and protected writes work through Amplify.
- A 10 MiB image and a 100 MiB video upload in multiple chunks, then download and play.
- Admin content-media uploads, public content reads, and the R2 upload-protection pause work.
- Payment sandbox callbacks, Resend email, Search Console OAuth, maps, and AI provider calls work from AWS.
- Each EventBridge schedule runs against staging and logs one completed result.

Amplify's public pages, Replit's published app, Neon, Firebase, and Cloudflare R2 remain unchanged until these checks pass. Keep custom-domain DNS pointed to its current host until production cutover is separately approved.
