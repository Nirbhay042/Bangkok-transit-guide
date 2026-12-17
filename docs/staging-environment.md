# Isolated staging database setup

This workspace uses `NEON_DEVELOPMENT_DATABASE_URL` for development and supports
a separate staging mode that refuses to use Replit's generic `DATABASE_URL`.
The development and production URLs must point to different Neon projects.

## Configure the separate staging project

In the separate Remix/Replit project, add these values through that project's
Secrets/environment settings:

- `APP_ENV=staging`
- `STAGING_DATABASE_URL` — the connection string for the new staging database
- `STAGING_DATABASE_NAME` — the exact database name in that staging URL
- `PRODUCTION_DATABASE_NAME` — the production database name, which must differ

Do not paste connection strings into chat or commit them to source control. Do
not copy production data into staging. Use synthetic test records unless you
have a separately approved anonymization process.

## Fail-closed checks

- Staging startup fails if any staging variable is missing.
- The staging URL must use PostgreSQL and its database path must match
  `STAGING_DATABASE_NAME`.
- Staging and production database names must be different.
- At server startup, the API queries the connected database identity and refuses
  to serve if it does not match the configured staging database name.
- Drizzle commands in staging mode resolve only `STAGING_DATABASE_URL`; they do
  not fall back to `DATABASE_URL`.

Before running a migration or restore, check the project and database name in
the provider console. Run destructive or restore tests only against the
confirmed staging database. Never run them against Production.

## Not yet completed

A separate Neon staging project exists, but its default branch is archived and
contains existing data. Do not use that branch as a fresh migration target or
run a reset against it. No active staging connection or restore drill has been
verified from this workspace. Production database recovery is managed by its
external provider and is not exposed through this app's admin panel.
