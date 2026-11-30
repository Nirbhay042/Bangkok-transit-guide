import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export interface TripStop {
  placeId: string;
  title: string;
  time: string;
  note: string;
  transitTip: string;
}

export interface TripPlannerLocation {
  id: string;
  name: string;
  address: string;
  category: string;
  latitude: number;
  longitude: number;
}

export interface TripPlannerContext {
  origin: TripPlannerLocation;
  destinations: TripPlannerLocation[];
  budgetThb: number;
  durationDays: number;
  travelStyle: "relaxed" | "balanced" | "packed";
  interests: string[];
}

export interface TripDay {
  id: string;
  title: string;
  area: string;
  stops: TripStop[];
  plannerContext?: TripPlannerContext;
}

export const tripsTable = pgTable(
  "travel_trips",
  {
    id: serial("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    days: jsonb("days").$type<TripDay[]>().notNull().default([]),
    shareToken: text("share_token"),
    shareEditable: boolean("share_editable").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("travel_trips_owner_created_idx").on(table.ownerId, table.createdAt),
    index("travel_trips_owner_updated_id_idx").on(table.ownerId, table.updatedAt, table.id),
    uniqueIndex("travel_trips_share_token_unique").on(table.shareToken),
  ],
);

export const insertTripSchema = createInsertSchema(tripsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTrip = z.infer<typeof insertTripSchema>;
export type Trip = typeof tripsTable.$inferSelect;
