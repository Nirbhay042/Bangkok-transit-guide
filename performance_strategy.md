# Performance Strategy

## Application and scope
- Bangkok Transit Guide: React/Vite frontend, Express 5 API, PostgreSQL through Drizzle/node-postgres. OpenAPI source is `lib/api-spec/openapi.yaml`; generated hooks/validators should be regenerated after contract changes.
- Scan axes: request latency/blocking work and database efficiency. No live database execution during performance scans.
- Mockup sandbox is design-only and has no production-serving config; do not mistake mockup behavior for a production hot path. The legacy `routes/auth.ts` local-password router is not mounted by the current API router.

## Hot paths
- Map search/nearby/road/transit handlers call external providers; `lib/mapProviders.ts` has bounded result caches and timeouts. Official rail catalogs in `lib/metroTimetable.ts` already coalesce pending refreshes.
- Public traveler photo gallery normally requests 12 items (API max 48), then resolves each image through the storage URL endpoint and content endpoint. Identity-name enrichment and repeated storage metadata reads are request dependencies.
- Admin overview polls every 30 seconds whenever the admin console is authorized. Firebase user lists, overview, and analytics currently enumerate the directory on request; Clerk registration analytics and exports page through provider records.
- Consented analytics ingestion and browser telemetry write continuously during opted-in browsing. Retention should not gate ingestion or report responses.
- Metro usage decisions use per-subject advisory locks; keep global maintenance outside those quota transactions.
- Saved-trip lists and forum comment threads need bounded summary/page contracts as user collections grow.

## Large / growing tables
- Actual row counts and query plans are unknown; do not describe any table as currently large without evidence.
- Naturally accumulating user data: `travel_trips` (full itinerary JSONB), `forum_comments`, `travel_reviews`, `traveler_photos`, and likes.
- Anonymous analytics sessions/events and browser telemetry have a 90-day retention policy; API metric minute buckets also retain 90 days. Bounded time retention is not a bound on row volume.
- Gallery offset is capped at 5000 but currently fetches two full prefixes of `offset + limit` into Node before slicing.

## Evidence and budgets
- No numeric performance budgets established.
- Task 362 logs (2026-11-30) had no usable production handler timings: deployment exited during startup with `ERR_MODULE_NOT_FOUND` for zod. Development logs showed only GET / returning 404 in 18 ms at initial review. Treat the startup failure as availability/deployment context, not proof of slow query/handler behavior.
- Prefer operation-count/source evidence when production timing samples are absent; explicitly label size-dependent impact and hypothetical examples.

## Dismissed categories
- (None yet)
