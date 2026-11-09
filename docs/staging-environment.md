# Isolated staging database setup

This workspace now supports a staging mode that refuses to use the generic
`DATABASE_URL`. It does not create another Replit project or provision an
external PostgreSQL instance for you.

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

No separate staging project/database is connected or verified from this
workspace. No staging CRUD, migration, reset, or restore drill has been run.
Replit-managed production backups remain controlled in Replit's Database
settings and are not exposed through this app's admin panel.
