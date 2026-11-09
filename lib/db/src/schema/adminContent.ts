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
  varchar,
} from "drizzle-orm/pg-core";

export const siteContentItemsTable = pgTable(
  "site_content_items",
  {
    id: serial("id").primaryKey(),
    contentType: varchar("content_type", { length: 24 }).notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 180 }).notNull(),
    summary: varchar("summary", { length: 320 }).notNull().default(""),
    body: text("body").notNull().default(""),
    category: varchar("category", { length: 100 }).notNull().default(""),
    tags: text("tags").array().notNull().default([]),
    imageUrl: text("image_url"),
    videoUrl: text("video_url"),
    imageAlt: varchar("image_alt", { length: 200 }),
    seoTitle: varchar("seo_title", { length: 70 }),
    metaDescription: varchar("meta_description", { length: 160 }),
    canonicalUrl: text("canonical_url"),
    ogImageUrl: text("og_image_url"),
    noIndex: varchar("no_index", { length: 5 }).notNull().default("false"),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("site_content_items_slug_unique").on(table.slug),
    index("site_content_items_type_status_idx").on(table.contentType, table.status),
    index("site_content_items_updated_idx").on(table.updatedAt),
  ],
);

export const siteContentVersionsTable = pgTable(
  "site_content_versions",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id").notNull().references(() => siteContentItemsTable.id, { onDelete: "cascade" }),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    editedBy: text("edited_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("site_content_versions_item_created_idx").on(table.itemId, table.createdAt)],
);

export const siteSettingsTable = pgTable("site_settings", {
  key: varchar("key", { length: 60 }).primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const siteSeoOverridesTable = pgTable("site_seo_overrides", {
  path: varchar("path", { length: 240 }).primaryKey(),
  title: varchar("title", { length: 70 }).notNull(),
  description: varchar("description", { length: 160 }).notNull(),
  canonicalUrl: text("canonical_url"),
  socialImageUrl: text("social_image_url"),
  noIndex: varchar("no_index", { length: 5 }).notNull().default("false"),
  keywords: text("keywords").array().notNull().default([]),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const siteMediaAssetsTable = pgTable(
  "site_media_assets",
  {
    assetId: varchar("asset_id", { length: 36 }).primaryKey(),
    objectPath: text("object_path").notNull(),
    mediaUrl: text("media_url").notNull(),
    contentType: varchar("content_type", { length: 80 }).notNull(),
    size: integer("size").notNull(),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("site_media_assets_object_path_unique").on(table.objectPath),
    uniqueIndex("site_media_assets_media_url_unique").on(table.mediaUrl),
    index("site_media_assets_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const siteRedirectsTable = pgTable(
  "site_redirects",
  {
    id: serial("id").primaryKey(),
    sourcePath: varchar("source_path", { length: 240 }).notNull().unique(),
    destinationPath: varchar("destination_path", { length: 240 }).notNull(),
    statusCode: integer("status_code").notNull().default(301),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("site_redirects_destination_idx").on(table.destinationPath),
    index("site_redirects_updated_idx").on(table.updatedAt),
  ],
);

export type SiteContentItem = typeof siteContentItemsTable.$inferSelect;
export type SiteContentVersion = typeof siteContentVersionsTable.$inferSelect;
export type SiteMediaAsset = typeof siteMediaAssetsTable.$inferSelect;
export type SiteRedirect = typeof siteRedirectsTable.$inferSelect;
