# Bangkok Transit Guide

Bangkok Transit Guide helps travelers plan trips, find practical city information, and share travel photos and experiences.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Database URLs: development requires `NEON_DEVELOPMENT_DATABASE_URL`; production requires `NEON_PRODUCTION_DATABASE_URL`; staging requires `STAGING_DATABASE_URL` plus its expected database names. Development and production must use separate Neon projects.
- `DATABASE_URL` remains Replit-managed but is not an app runtime fallback. The one-time development migration script reads it only as the preserved source.
- R2 runtime: `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_PUBLIC_PREFIXES`. Public object prefixes map to the existing `public/0`, `public/1`, and subsequent R2 migration prefixes.
- Legacy `PRIVATE_OBJECT_DIR` and `PUBLIC_OBJECT_SEARCH_PATHS` are only for the one-time object migration and legacy GCS URL normalization; the app does not connect to Replit App Storage.
- R2 monitoring: `CLOUDFLARE_API_TOKEN` — Cloudflare Account Analytics:Read token, separate from the S3-compatible R2 keys
- R2 bucket: `R2_BUCKET_NAME` is `bangkok-transit-guide-media` in the configured environment

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/bangkok-travel-guide/src/pages/` — traveler pages and the existing Admin Panel
- `artifacts/api-server/src/routes/` — API route handlers; `lib/r2StorageMonitoring.ts` owns R2 monitoring and upload protection
- `lib/db/src/schema/` — Drizzle database schema, including R2 history and protection records
- `lib/api-spec/openapi.yaml` — API contract source; regenerate clients with the codegen command above
- `artifacts/bangkok-travel-guide/src/index.css` — shared visual theme

## Architecture decisions

- Public SEO and Search Console must use `https://bangkoktransitguide.com/`; never publish the Replit alias in canonicals, Open Graph URLs, robots.txt, or sitemaps. The static web artifact uses an early browser redirect for the alias because static hosting cannot issue host-based HTTP redirects; API routes redirect server-side.
- Public travel-guide pages for hotels, restaurants, markets, attractions, Metro, buses, and areas are indexable. The trip planner and traveler photo gallery (`/photos`) are admin-only and must be noindex and excluded from the sitemap; personal account pages and data must also stay out of search results. `noindex` controls search visibility, not in-app access.
- Cloudflare GraphQL analytics support storage, operations, and bandwidth metrics, but they are not invoice data; application thresholds are not a Cloudflare hard spending cap.
- Upload protection checks server-side and fails closed when R2 monitoring is missing, stale, or failing; existing downloads remain available.
- New R2 uploads stream through authenticated API routes with one-use reservations instead of exposing presigned object URLs.
- All application media reads, writes, and deletes use Cloudflare R2; Replit App Storage is not a runtime provider.
- The R2 monitoring token uses Account Analytics:Read and is separate from the bucket's S3-compatible access keys.

## Product

The site includes trip planning, transit and hotel guidance, food and community features, and an Admin Panel. Admins can review R2 capacity, alerts, monitoring health, and upload-protection controls.

## User preferences

- Keep the original Replit media files; do not delete them during R2 migration.

## Gotchas

- The Cloudflare analytics token is not the same credential as `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. Until monitoring is configured and fresh, R2 upload requests are intentionally blocked.
- Keep new upload routes behind the storage policy and reservation checks; do not return direct R2 presigned upload URLs to browsers.
- Cloudflare bandwidth analytics omit transfers below 100 KiB; storage GB-month figures are estimates, not invoice amounts.
- Replit Publish does not apply schema changes to the external Neon production database; update Neon before publishing code that depends on a database schema change.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See `lib/api-spec/openapi.yaml` for the generated API contract source
