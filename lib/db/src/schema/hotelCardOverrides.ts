import { createInsertSchema } from "drizzle-zod";
import { index, jsonb, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export type HotelCardOverrideData = {
  name?: string;
  location?: string;
  address?: string;
  description?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageCredit?: string;
  imageSource?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  nightlyPrice?: string;
  snapshotPriceAmount?: number;
  snapshotCurrency?: string;
  stars?: string;
  starClass?: string;
  propertyType?: string;
  transit?: string;
  website?: string;
  bookingUrl?: string;
  offerPriceInr?: number;
  perks?: string[];
  promoLabels?: string[];
  nearby?: string[];
  originalPriceAmount?: number;
  tripSavingsAmount?: number;
  couponAppliedAmount?: number;
  originalPrice?: string;
  discountPercent?: string;
  tripSavings?: string;
  couponApplied?: string;
  soldOutText?: string;
  bookingActivity?: string;
};

export const hotelCardOverridesTable = pgTable(
  "hotel_card_overrides",
  {
    hotelId: varchar("hotel_id", { length: 240 }).primaryKey(),
    overrides: jsonb("overrides").$type<HotelCardOverrideData>().notNull().default({}),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("hotel_card_overrides_deleted_idx").on(table.deletedAt),
    index("hotel_card_overrides_updated_idx").on(table.updatedAt),
  ],
);

export const insertHotelCardOverrideSchema = createInsertSchema(hotelCardOverridesTable).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertHotelCardOverride = z.infer<typeof insertHotelCardOverrideSchema>;
export type HotelCardOverride = typeof hotelCardOverridesTable.$inferSelect;
