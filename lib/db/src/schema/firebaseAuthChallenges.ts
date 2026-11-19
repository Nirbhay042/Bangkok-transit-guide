import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const firebaseAuthChallengesTable = pgTable("firebase_auth_challenges", {
  id: uuid("id").defaultRandom().primaryKey(),
  firebaseUid: text("firebase_uid").notNull(),
  email: text("email").notNull(),
  purpose: text("purpose").notNull(),
  codeHash: text("code_hash").notNull(),
  attemptCount: integer("attempt_count").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("firebase_auth_challenges_lookup_idx").on(table.email, table.purpose, table.createdAt),
  index("firebase_auth_challenges_uid_idx").on(table.firebaseUid, table.purpose, table.createdAt),
  index("firebase_auth_challenges_expiry_idx").on(table.expiresAt),
]);

export const insertFirebaseAuthChallengeSchema = createInsertSchema(firebaseAuthChallengesTable)
  .omit({ id: true, createdAt: true });
export type InsertFirebaseAuthChallenge = z.infer<typeof insertFirebaseAuthChallengeSchema>;
export type FirebaseAuthChallenge = typeof firebaseAuthChallengesTable.$inferSelect;
