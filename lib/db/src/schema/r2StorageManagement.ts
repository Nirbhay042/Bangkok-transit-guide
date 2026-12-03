import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const r2StorageSettingsTable = pgTable("r2_storage_settings", {
  id: text("id").primaryKey().default("default"),
  warningPercent: integer("warning_percent").notNull().default(80),
  criticalPercent: integer("critical_percent").notNull().default(90),
  blockPercent: integer("block_percent").notNull().default(95),
  fullPercent: integer("full_percent").notNull().default(100),
  allowanceGbMonth: integer("allowance_gb_month").notNull().default(10),
  notificationEmail: text("notification_email"),
  monitoringFrequencyMinutes: integer("monitoring_frequency_minutes").notNull().default(15),
  automaticProtectionEnabled: boolean("automatic_protection_enabled").notNull().default(true),
  manualUploadsPaused: boolean("manual_uploads_paused").notNull().default(false),
  paidUsageApproved: boolean("paid_usage_approved").notNull().default(false),
  paidUsageReason: text("paid_usage_reason"),
  paidUsageApprovedBy: text("paid_usage_approved_by"),
  paidUsageApprovedAt: timestamp("paid_usage_approved_at", { withTimezone: true }),
  activeStoragePhase: integer("active_storage_phase").notNull().default(0),
  activeClassAPhase: integer("active_class_a_phase").notNull().default(0),
  activeClassBPhase: integer("active_class_b_phase").notNull().default(0),
  updatedByUserId: text("updated_by_user_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const r2StorageSnapshotsTable = pgTable(
  "r2_storage_snapshots",
  {
    id: serial("id").primaryKey(),
    bucketName: text("bucket_name").notNull(),
    sampledAt: timestamp("sampled_at", { withTimezone: true }).notNull(),
    storedBytes: bigint("stored_bytes", { mode: "number" }).notNull(),
    metadataBytes: bigint("metadata_bytes", { mode: "number" }).notNull().default(0),
    objectCount: bigint("object_count", { mode: "number" }).notNull().default(0),
    pendingMultipartUploads: bigint("pending_multipart_uploads", { mode: "number" }).notNull().default(0),
    classAOperations: bigint("class_a_operations", { mode: "number" }),
    classBOperations: bigint("class_b_operations", { mode: "number" }),
    bytesUploaded: bigint("bytes_uploaded", { mode: "number" }),
    bytesDownloaded: bigint("bytes_downloaded", { mode: "number" }),
    operationWindowStart: timestamp("operation_window_start", { withTimezone: true }),
    operationWindowEnd: timestamp("operation_window_end", { withTimezone: true }),
  },
  (table) => [
    index("r2_storage_snapshots_sampled_at_idx").on(table.sampledAt),
    uniqueIndex("r2_storage_snapshots_bucket_sample_unique").on(table.bucketName, table.sampledAt),
  ],
);

export const r2StorageUploadReservationsTable = pgTable(
  "r2_storage_upload_reservations",
  {
    id: serial("id").primaryKey(),
    objectPath: text("object_path").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    reservedBytes: bigint("reserved_bytes", { mode: "number" }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    uploadStartedAt: timestamp("upload_started_at", { withTimezone: true }),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("r2_storage_upload_reservations_object_path_unique").on(table.objectPath),
    index("r2_storage_upload_reservations_expires_at_idx").on(table.expiresAt),
  ],
);

export const r2StorageMonitorRunsTable = pgTable(
  "r2_storage_monitor_runs",
  {
    id: serial("id").primaryKey(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    status: text("status").notNull().default("running"),
    failureCode: text("failure_code"),
    retryCount: integer("retry_count").notNull().default(0),
    snapshotId: integer("snapshot_id"),
  },
  (table) => [index("r2_storage_monitor_runs_started_at_idx").on(table.startedAt)],
);

export const r2StorageAlertsTable = pgTable(
  "r2_storage_alerts",
  {
    id: serial("id").primaryKey(),
    dedupeKey: text("dedupe_key").notNull(),
    metric: text("metric").notNull(),
    thresholdPercent: integer("threshold_percent").notNull(),
    observedValue: bigint("observed_value", { mode: "number" }).notNull(),
    snapshotId: integer("snapshot_id"),
    emailStatus: text("email_status").notNull().default("pending"),
    emailError: text("email_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("r2_storage_alerts_dedupe_key_unique").on(table.dedupeKey),
    index("r2_storage_alerts_created_at_idx").on(table.createdAt),
  ],
);

export const r2StorageProtectionEventsTable = pgTable(
  "r2_storage_protection_events",
  {
    id: serial("id").primaryKey(),
    actorUserId: text("actor_user_id").notNull(),
    action: text("action").notNull(),
    mode: text("mode"),
    reason: text("reason"),
    paidUsageApproved: boolean("paid_usage_approved").notNull().default(false),
    usageBytesAtAction: bigint("usage_bytes_at_action", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("r2_storage_protection_events_created_at_idx").on(table.createdAt)],
);

export type R2StorageSettings = typeof r2StorageSettingsTable.$inferSelect;
export type R2StorageSnapshot = typeof r2StorageSnapshotsTable.$inferSelect;
export type R2StorageUploadReservation = typeof r2StorageUploadReservationsTable.$inferSelect;
export type R2StorageMonitorRun = typeof r2StorageMonitorRunsTable.$inferSelect;
export type R2StorageAlert = typeof r2StorageAlertsTable.$inferSelect;
export type R2StorageProtectionEvent = typeof r2StorageProtectionEventsTable.$inferSelect;

export const insertR2StorageSettingsSchema = createInsertSchema(r2StorageSettingsTable)
  .omit({ updatedAt: true });
export type InsertR2StorageSettings = z.infer<typeof insertR2StorageSettingsSchema>;

export const insertR2StorageSnapshotSchema = createInsertSchema(r2StorageSnapshotsTable)
  .omit({ id: true });
export type InsertR2StorageSnapshot = z.infer<typeof insertR2StorageSnapshotSchema>;

export const insertR2StorageUploadReservationSchema = createInsertSchema(r2StorageUploadReservationsTable)
  .omit({ id: true, createdAt: true, uploadStartedAt: true, uploadedAt: true, releasedAt: true });
export type InsertR2StorageUploadReservation = z.infer<typeof insertR2StorageUploadReservationSchema>;

export const insertR2StorageMonitorRunSchema = createInsertSchema(r2StorageMonitorRunsTable)
  .omit({ id: true });
export type InsertR2StorageMonitorRun = z.infer<typeof insertR2StorageMonitorRunSchema>;

export const insertR2StorageAlertSchema = createInsertSchema(r2StorageAlertsTable)
  .omit({ id: true, createdAt: true, sentAt: true });
export type InsertR2StorageAlert = z.infer<typeof insertR2StorageAlertSchema>;

export const insertR2StorageProtectionEventSchema = createInsertSchema(r2StorageProtectionEventsTable)
  .omit({ id: true, createdAt: true });
export type InsertR2StorageProtectionEvent = z.infer<typeof insertR2StorageProtectionEventSchema>;
