import {
  doublePrecision,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const mapSavedLocationsTable = pgTable(
  "saved_map_locations",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    locationId: text("location_id").notNull(),
    name: text("name").notNull(),
    address: text("address").notNull(),
    category: text("category").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("saved_map_locations_user_location_unique").on(
      table.userId,
      table.locationId,
    ),
  ],
);

export const insertMapSavedLocationSchema = createInsertSchema(mapSavedLocationsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertMapSavedLocation = z.infer<typeof insertMapSavedLocationSchema>;
export type MapSavedLocation = typeof mapSavedLocationsTable.$inferSelect;
