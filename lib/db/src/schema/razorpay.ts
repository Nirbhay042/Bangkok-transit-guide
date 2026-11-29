import { createInsertSchema } from "drizzle-zod";
import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const razorpayPlanConfigsTable = pgTable("razorpay_plan_configs", {
  configHash: varchar("config_hash", { length: 64 }).primaryKey(),
  providerPlanId: varchar("provider_plan_id", { length: 64 }).notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const razorpaySubscriptionsTable = pgTable(
  "razorpay_subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    providerSubscriptionId: varchar("provider_subscription_id", { length: 64 }).notNull(),
    providerPlanId: varchar("provider_plan_id", { length: 64 }).notNull(),
    planName: varchar("plan_name", { length: 120 }).notNull(),
    planDescription: varchar("plan_description", { length: 240 }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    period: varchar("period", { length: 12 }).notNull(),
    interval: integer("interval").notNull(),
    totalCycles: integer("total_cycles").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("created"),
    currentPeriodEndsAt: timestamp("current_period_ends_at", { withTimezone: true }),
    cancelAtCycleEnd: boolean("cancel_at_cycle_end").notNull().default(false),
    lastWebhookAt: timestamp("last_webhook_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("razorpay_subscriptions_provider_id_idx").on(table.providerSubscriptionId),
    index("razorpay_subscriptions_user_created_idx").on(table.userId, table.createdAt),
    index("razorpay_subscriptions_user_status_idx").on(table.userId, table.status),
  ],
);

export const razorpayPremiumPassesTable = pgTable(
  "razorpay_premium_passes",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    providerOrderId: varchar("provider_order_id", { length: 64 }).notNull(),
    providerPaymentId: varchar("provider_payment_id", { length: 64 }),
    planName: varchar("plan_name", { length: 120 }).notNull(),
    planDescription: varchar("plan_description", { length: 240 }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    durationDays: integer("duration_days").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("created"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    lastWebhookAt: timestamp("last_webhook_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("razorpay_premium_passes_order_id_idx").on(table.providerOrderId),
    uniqueIndex("razorpay_premium_passes_payment_id_idx").on(table.providerPaymentId),
    index("razorpay_premium_passes_user_created_idx").on(table.userId, table.createdAt),
    index("razorpay_premium_passes_user_expiry_idx").on(table.userId, table.expiresAt),
  ],
);

export const razorpayPremiumPassPaymentsTable = pgTable(
  "razorpay_premium_pass_payments",
  {
    id: serial("id").primaryKey(),
    premiumPassId: integer("premium_pass_id")
      .notNull()
      .references(() => razorpayPremiumPassesTable.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    providerPaymentId: varchar("provider_payment_id", { length: 64 }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("razorpay_premium_pass_payments_provider_id_idx").on(table.providerPaymentId),
    index("razorpay_premium_pass_payments_user_created_idx").on(table.userId, table.createdAt),
    index("razorpay_premium_pass_payments_pass_created_idx").on(table.premiumPassId, table.createdAt),
  ],
);

export const razorpayPaymentsTable = pgTable(
  "razorpay_payments",
  {
    id: serial("id").primaryKey(),
    subscriptionId: integer("subscription_id")
      .notNull()
      .references(() => razorpaySubscriptionsTable.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    providerPaymentId: varchar("provider_payment_id", { length: 64 }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("razorpay_payments_provider_id_idx").on(table.providerPaymentId),
    index("razorpay_payments_user_created_idx").on(table.userId, table.createdAt),
    index("razorpay_payments_subscription_created_idx").on(table.subscriptionId, table.createdAt),
  ],
);

export const razorpayWebhookEventsTable = pgTable("razorpay_webhook_events", {
  eventId: varchar("event_id", { length: 128 }).primaryKey(),
  eventType: varchar("event_type", { length: 64 }).notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

export const metroDailyUsageTable = pgTable(
  "metro_daily_usage",
  {
    id: serial("id").primaryKey(),
    subjectType: varchar("subject_type", { length: 8 }).notNull(),
    subjectHash: varchar("subject_hash", { length: 64 }).notNull(),
    usageDate: date("usage_date").notNull(),
    useCount: integer("use_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("metro_daily_usage_subject_date_idx")
      .on(table.subjectType, table.subjectHash, table.usageDate),
    index("metro_daily_usage_date_idx").on(table.usageDate),
  ],
);

export const metroUsageRequestsTable = pgTable(
  "metro_usage_requests",
  {
    id: serial("id").primaryKey(),
    requestId: varchar("request_id", { length: 36 }).notNull(),
    identityHash: varchar("identity_hash", { length: 64 }).notNull(),
    usageDate: date("usage_date").notNull(),
    allowed: boolean("allowed").notNull(),
    premium: boolean("premium").notNull(),
    used: integer("used").notNull(),
    remaining: integer("remaining"),
    resetsAt: timestamp("resets_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("metro_usage_requests_id_identity_idx").on(table.requestId, table.identityHash),
    index("metro_usage_requests_date_idx").on(table.usageDate),
  ],
);

export const insertRazorpaySubscriptionSchema = createInsertSchema(razorpaySubscriptionsTable)
  .omit({ id: true, createdAt: true, updatedAt: true, lastWebhookAt: true });
export const insertRazorpayPaymentSchema = createInsertSchema(razorpayPaymentsTable)
  .omit({ id: true, createdAt: true, updatedAt: true });

export type RazorpayPlanConfig = typeof razorpayPlanConfigsTable.$inferSelect;
export type RazorpaySubscription = typeof razorpaySubscriptionsTable.$inferSelect;
export type RazorpayPremiumPass = typeof razorpayPremiumPassesTable.$inferSelect;
export type InsertRazorpaySubscription = z.infer<typeof insertRazorpaySubscriptionSchema>;
export type RazorpayPayment = typeof razorpayPaymentsTable.$inferSelect;
export type InsertRazorpayPayment = z.infer<typeof insertRazorpayPaymentSchema>;
export type RazorpayWebhookEvent = typeof razorpayWebhookEventsTable.$inferSelect;
