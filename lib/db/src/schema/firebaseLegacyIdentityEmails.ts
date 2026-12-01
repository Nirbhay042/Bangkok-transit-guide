import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const firebaseLegacyIdentityEmailsTable = pgTable(
  "firebase_legacy_identity_emails",
  {
    emailHash: text("email_hash").primaryKey(),
    appUserId: text("app_user_id"),
    isAmbiguous: boolean("is_ambiguous").notNull().default(false),
    isMigrationComplete: boolean("is_migration_complete").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const FIREBASE_LEGACY_IDENTITY_MIGRATION_MARKER =
  "__system__:clerk-firebase-email-snapshot:v1";
