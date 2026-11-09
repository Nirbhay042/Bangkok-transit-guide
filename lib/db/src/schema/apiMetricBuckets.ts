import {
  bigint,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const apiMetricBucketsTable = pgTable(
  "api_metric_buckets",
  {
    id: serial("id").primaryKey(),
    bucketStart: timestamp("bucket_start", { withTimezone: true }).notNull(),
    method: text("method").notNull(),
    route: text("route").notNull(),
    statusCode: integer("status_code").notNull(),
    requestCount: integer("request_count").notNull().default(0),
    totalDurationMs: bigint("total_duration_ms", { mode: "number" }).notNull().default(0),
    maxDurationMs: integer("max_duration_ms").notNull().default(0),
    requestBytes: bigint("request_bytes", { mode: "number" }).notNull().default(0),
    responseBytes: bigint("response_bytes", { mode: "number" }).notNull().default(0),
  },
  (table) => [
    uniqueIndex("api_metric_buckets_key_unique").on(
      table.bucketStart,
      table.method,
      table.route,
      table.statusCode,
    ),
    index("api_metric_buckets_time_idx").on(table.bucketStart),
  ],
);

export const systemRuntimeEventsTable = pgTable(
  "system_runtime_events",
  {
    id: serial("id").primaryKey(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    nodeVersion: text("node_version").notNull(),
    environment: text("environment").notNull(),
  },
  (table) => [index("system_runtime_events_started_idx").on(table.startedAt)],
);
