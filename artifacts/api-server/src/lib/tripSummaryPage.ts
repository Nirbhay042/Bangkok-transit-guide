import { sql } from "drizzle-orm";
import type { PageCursor } from "./pageCursor";

export interface TripSummaryRow extends Record<string, unknown> {
  id: number;
  title: string;
  updatedAt: Date;
  cursorTime: string;
  dayCount: number;
  stopCount: number;
  areas: string[];
}

export function tripSummaryPageQuery(ownerId: string, limit: number, cursor?: PageCursor) {
  // The LIMIT runs before JSON expansion. Full days never leave PostgreSQL.
  return sql`
    with listed as materialized (
      select id, title, days, updated_at from travel_trips
      where owner_id = ${ownerId}
        ${cursor ? sql`and (updated_at, id) < (${cursor.time}::timestamptz, ${Number(cursor.id)})` : sql``}
      order by updated_at desc, id desc limit ${limit + 1}
    )
    select id, title, updated_at as "updatedAt", updated_at::text as "cursorTime",
      jsonb_array_length(days) as "dayCount",
      (select coalesce(sum(jsonb_array_length(day->'stops')), 0)::int
        from jsonb_array_elements(days) day) as "stopCount",
      array(select area from (
        select day->>'area' as area, min(ordinal) as first_seen
        from jsonb_array_elements(days) with ordinality as d(day, ordinal)
        group by day->>'area' order by first_seen limit 3
      ) areas) as areas
    from listed order by updated_at desc, id desc`;
}
