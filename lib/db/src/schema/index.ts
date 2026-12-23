// Export your models here. Add one export per file
// export * from "./posts";
//
// Each model/table should ideally be split into different files.
// Each model/table should define a Drizzle table, insert schema, and types:
//
//   import { pgTable, text, serial } from "drizzle-orm/pg-core";
//   import { createInsertSchema } from "drizzle-zod";
//   import { z } from "zod/v4";
//
//   export const postsTable = pgTable("posts", {
//     id: serial("id").primaryKey(),
//     title: text("title").notNull(),
//   });
//
//   export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true });
//   export type InsertPost = z.infer<typeof insertPostSchema>;
//   export type Post = typeof postsTable.$inferSelect;

export * from "./travelerProfiles";
export * from "./reviews";
export * from "./favorites";
export * from "./trips";
export * from "./community";
export * from "./points";
export * from "./photoUploads";
export * from "./contentReports";
export * from "./travelerPhotos";
export * from "./mapSavedLocations";
export * from "./auth";
export * from "./firebaseAuthChallenges";
export * from "./firebaseIdentityLinks";
export * from "./firebaseLegacyIdentityEmails";
export * from "./systemErrorEvents";
export * from "./adminAuditEvents";
export * from "./siteFeedback";
export * from "./siteAnalytics";
export * from "./siteAnalyticsAggregates";
export * from "./siteNotifications";
export * from "./adminContent";
export * from "./hotelCardOverrides";
export * from "./apiMetricBuckets";
export * from "./browserTelemetry";
export * from "./razorpay";
export * from "./r2StorageManagement";