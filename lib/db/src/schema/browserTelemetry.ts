import { doublePrecision, index, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const browserTelemetrySamplesTable = pgTable(
  "browser_telemetry_samples",
  {
    id: serial("id").primaryKey(),
    pageKey: text("page_key").notNull(),
    device: text("device").notNull(),
    metric: text("metric").notNull(),
    value: doublePrecision("value").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("browser_telemetry_recorded_idx").on(table.recordedAt),
    index("browser_telemetry_metric_page_idx").on(table.metric, table.pageKey, table.recordedAt),
  ],
);
