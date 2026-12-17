import { sql } from "drizzle-orm";
import type { PageCursor } from "./pageCursor";

export interface PhotoPageRow extends Record<string, unknown> {
  id: string;
  source: "review" | "memory";
  placeId: string;
  userId: string;
  rating: number | null;
  body: string;
  photoPath: string;
  mediaType: "image" | "video";
  username: string | null;
  createdAt: Date;
  cursorTime: string;
}

export function travelerPhotoPageQuery(limit: number, placeId?: string, cursor?: PageCursor) {
  // Collation is explicit so ORDER BY and cursor comparisons always agree,
  // including source-qualified string IDs at equal timestamps.
  const afterReview = cursor
    ? sql`and (created_at, ('review:' || id::text) collate "C") <
        (${cursor.time}::timestamptz, ${cursor.id} collate "C")`
    : sql``;
  const afterMemory = cursor
    ? sql`and (created_at, ('memory:' || id::text) collate "C") <
        (${cursor.time}::timestamptz, ${cursor.id} collate "C")`
    : sql``;
  return sql`
    select *, "createdAt"::text as "cursorTime" from (
      (select 'review:' || id::text as id, 'review' as source,
        place_id as "placeId", user_id as "userId", rating, body,
        photo_path as "photoPath", 'image'::text as "mediaType",
        null::text as username, created_at as "createdAt"
       from travel_reviews
       where is_hidden = false and photo_path is not null
         ${placeId ? sql`and place_id = ${placeId}` : sql``}
         ${afterReview}
       order by created_at desc, ('review:' || id::text) collate "C" desc
       limit ${limit + 1})
      union all
      (select 'memory:' || id::text as id, 'memory' as source,
        place_id as "placeId", user_id as "userId", null::integer as rating,
        caption as body, photo_path as "photoPath", media_type as "mediaType",
        username, created_at as "createdAt"
       from traveler_photos where true
         ${placeId ? sql`and place_id = ${placeId}` : sql``}
         ${afterMemory}
       order by created_at desc, ('memory:' || id::text) collate "C" desc
       limit ${limit + 1})
    ) photos
    order by "createdAt" desc, id collate "C" desc
    limit ${limit + 1}`;
}
