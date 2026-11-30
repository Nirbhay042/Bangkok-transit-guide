import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { PgDialect } from "drizzle-orm/pg-core";
import { decodePageCursor, encodePageCursor, pageResult } from "../src/lib/pageCursor.ts";
import { travelerPhotoPageQuery } from "../src/lib/travelerPhotoPage.ts";
import { tripSummaryPageQuery } from "../src/lib/tripSummaryPage.ts";
import { forumCommentPageQuery } from "../src/lib/forumCommentPage.ts";
import {
  ListForumCommentsQueryParams, ListForumCommentsResponse,
  ListTravelerPhotosQueryParams, ListTravelerPhotosResponse,
  ListTripsQueryParams, ListTripsResponse,
} from "../../../lib/api-zod/src/generated/api.ts";
import { resolveDatabaseConnectionConfig } from "../../../lib/db/src/environment.ts";

const dialect = new PgDialect();
const time = "2026-11-30 12:34:56.123456+00";

test("cursors preserve microseconds, validate IDs, and cannot cross lists or filters", () => {
  const cursor = { time, id: "review:123" };
  const value = encodePageCursor("photos:siam", cursor);
  assert.deepEqual(decodePageCursor(value, "photos:siam", true), cursor);
  assert.equal(decodePageCursor(undefined, "trips"), undefined);
  assert.throws(() => decodePageCursor(value, "photos:silom", true));
  assert.throws(() => decodePageCursor(value, "trips"));
  for (const bad of ["", "!", "x".repeat(513), "null", "[]"]) {
    assert.throws(() => decodePageCursor(bad, "trips"));
  }
  for (const id of ["0", "-1", "2147483648", "1;select", "review:1"]) {
    assert.throws(() => decodePageCursor(encodePageCursor("trips", { time, id }), "trips"));
  }
  for (const badTime of ["not-a-date", "2026-11-30", "infinity", "2026-99-99 12:00:00+00", "2026-02-30 12:00:00+00", "2026-11-30 24:00:00+00"]) {
    assert.throws(() => decodePageCursor(encodePageCursor("trips", { time: badTime, id: "1" }), "trips"));
  }
});

test("query schemas bound page sizes and coerce real URL query strings", () => {
  for (const [schema, defaultLimit, max] of [
    [ListForumCommentsQueryParams, 30, 50],
    [ListTravelerPhotosQueryParams, 12, 48],
    [ListTripsQueryParams, 12, 48],
  ]) {
    assert.equal(schema.parse({}).limit, defaultLimit);
    assert.equal(schema.parse({ limit: "2" }).limit, 2);
    for (const limit of ["0", "-1", "1.5", "no", String(max + 1)]) {
      assert.equal(schema.safeParse({ limit }).success, false);
    }
  }
});

test("page metadata uses the last returned row, not the lookahead row", () => {
  const rows = [3, 2, 1].map((id) => ({ id, cursorTime: time }));
  const result = pageResult(rows, 2, "trips");
  assert.deepEqual(result.page.map((row) => row.id), [3, 2]);
  assert.deepEqual(decodePageCursor(result.nextCursor, "trips"), { time, id: "2" });
  assert.equal(pageResult(rows.slice(0, 2), 2, "trips").nextCursor, null);
  assert.equal(pageResult([], 2, "trips").nextCursor, null);
});

test("photo UNION pages and trip summaries are bounded inside PostgreSQL", () => {
  const place = "siam' OR true --";
  const photo = dialect.sqlToQuery(travelerPhotoPageQuery(12, place, { time, id: "memory:1" }));
  assert.match(photo.sql, /union all/i);
  assert.equal((photo.sql.match(/limit \$/g) ?? []).length, 3);
  assert.equal((photo.sql.match(/collate "C"/g) ?? []).length, 7);
  assert.equal(photo.sql.includes(place), false);
  assert.equal(photo.params.filter((value) => value === place).length, 2);
  assert.equal(photo.params.filter((value) => value === 13).length, 3);
  assert.doesNotMatch(photo.sql, /offset/i);
  const trips = dialect.sqlToQuery(tripSummaryPageQuery("owner", 12, { time, id: "1" }));
  assert.match(trips.sql, /with listed as materialized/i);
  assert.match(trips.sql, /owner_id = \$/);
  assert.match(trips.sql, /order by updated_at desc, id desc limit \$/);
  assert.doesNotMatch(trips.sql.split(")")[1] ?? "", /select \*/);
  assert.equal(trips.params.includes(13), true);
  const comments = dialect.sqlToQuery(forumCommentPageQuery(7, 30, { time, id: "1" }));
  assert.match(comments.sql, /post_id = \$\d+ and is_hidden = false/);
  assert.match(comments.sql, /order by created_at desc, id desc limit \$/);
  assert.equal(comments.params.at(-1), 31);
});

// Opt-in integration test. Uses only VALUES-backed CTEs, so it neither reads
// application records nor creates/modifies any schema objects or saved data.
test("PostgreSQL pagination handles source transitions, ties, hidden rows, and summaries", {
  skip: process.env.DATA_LAYER_POSTGRES_TEST !== "1",
}, async () => {
  const config = resolveDatabaseConnectionConfig();
  assert.equal(config.environment, "development", "Fixture queries must only run in development");
  const requireDb = createRequire(new URL("../../../lib/db/package.json", import.meta.url));
  const { Client } = requireDb("pg");
  const client = new Client({ connectionString: config.connectionString, connectionTimeoutMillis: 10000 });
  await client.connect();
  async function run(query, fixture) {
    const compiled = dialect.sqlToQuery(query);
    return (await client.query(`${fixture} ${compiled.sql}`, compiled.params)).rows;
  }
  const photoFixture = `with travel_reviews(id, place_id, user_id, rating, body, photo_path, created_at, is_hidden) as (
    values (1, 'siam', 'a', 5, 'review', '/r1', '2026-11-30 12:00:00.123456+00'::timestamptz, false),
      (2, 'siam', 'b', 4, 'hidden', '/r2', '2026-11-30 13:00:00+00'::timestamptz, true),
      (9, 'siam', 'a', 5, 'review', '/r9', '2026-11-30 12:00:00.123456+00'::timestamptz, false),
      (10, 'siam', 'a', 5, 'review', '/r10', '2026-11-30 12:00:00.123456+00'::timestamptz, false),
      (11, 'silom', 'a', 5, 'other', '/r11', '2026-11-30 14:00:00+00'::timestamptz, false),
      (12, 'siam', 'a', 5, 'no photo', null, '2026-11-30 14:00:00+00'::timestamptz, false)
    ), traveler_photos(id, place_id, user_id, caption, photo_path, created_at) as (
    values (1, 'siam', 'a', 'memory', '/m1', '2026-11-30 12:00:00.123456+00'::timestamptz),
      (2, 'siam', 'b', 'older', '/m2', '2026-11-30 12:00:00.123455+00'::timestamptz)
    )`;
  try {
    let cursor;
    const ids = [];
    do {
      const rows = await run(travelerPhotoPageQuery(2, "siam", cursor), photoFixture);
      assert.ok(rows.length <= 3);
      const { page, nextCursor } = pageResult(rows, 2, "photos:siam");
      ListTravelerPhotosResponse.parse({ photos: page.map((photo) => ({
        ...photo, authorName: "Traveler", likesCount: 0, likedByMe: false, isMine: false,
      })), total: 5, nextCursor });
      ids.push(...page.map((photo) => photo.id));
      cursor = nextCursor ? decodePageCursor(nextCursor, "photos:siam", true) : undefined;
    } while (cursor);
    assert.deepEqual(ids, ["review:9", "review:10", "review:1", "memory:1", "memory:2"]);
    const allPlaces = await run(travelerPhotoPageQuery(48), photoFixture);
    assert.equal(allPlaces.length, 6);
    assert.equal(allPlaces[0].id, "review:11");

    const commentFixture = `with forum_comments(id, post_id, user_id, body, created_at, is_hidden) as (
      values (1, 7, 'a', 'first reply', '2026-11-30 12:00:00.123456+00'::timestamptz, false),
        (2, 7, 'b', 'second reply', '2026-11-30 12:00:00.123456+00'::timestamptz, false),
        (3, 7, 'c', 'hidden reply', '2026-11-30 14:00:00+00'::timestamptz, true),
        (4, 8, 'd', 'other post', '2026-11-30 14:00:00+00'::timestamptz, false)
    )`;
    const first = pageResult(await run(forumCommentPageQuery(7, 1), commentFixture), 1, "comments:7");
    assert.deepEqual(first.page.map((row) => row.id), [2]);
    ListForumCommentsResponse.parse({ comments: first.page.map((row) => ({ ...row, authorName: "Traveler" })), nextCursor: first.nextCursor });
    const second = pageResult(await run(forumCommentPageQuery(7, 1, decodePageCursor(first.nextCursor, "comments:7")), commentFixture), 1, "comments:7");
    assert.deepEqual(second.page.map((row) => row.id), [1]);
    assert.equal(second.nextCursor, null);
    assert.deepEqual(await run(forumCommentPageQuery(99, 30), commentFixture), []);

    // The query itself starts WITH, so nest the real query inside the fixture.
    const tripFixture = `with travel_trips(id, owner_id, title, updated_at, days) as (
      values (1, 'a', 'Trip A', '2026-11-30 12:00:00.123456+00'::timestamptz,
        '[{"area":"Siam","stops":[{"note":"private note","transitTip":"tip"},{}]},
          {"area":"Silom","stops":[]},{"area":"Siam","stops":[{}]},
          {"area":"Asok","stops":[]},{"area":"Riverside","stops":[]}]'::jsonb),
        (2, 'a', 'Empty trip', '2026-11-30 12:00:00.123456+00'::timestamptz, '[]'::jsonb),
        (3, 'b', 'Other owner', '2026-11-30 14:00:00+00'::timestamptz, '[]'::jsonb)
    )`;
    async function trips(owner, after) {
      const compiled = dialect.sqlToQuery(tripSummaryPageQuery(owner, 1, after));
      return (await client.query(`${tripFixture} select * from (${compiled.sql}) summaries`, compiled.params)).rows;
    }
    const trip1 = pageResult(await trips("a"), 1, "trips");
    assert.deepEqual(trip1.page.map((row) => row.id), [2]);
    assert.equal(trip1.page[0].dayCount, 0);
    assert.equal(trip1.page[0].stopCount, 0);
    const trip2 = pageResult(await trips("a", decodePageCursor(trip1.nextCursor, "trips")), 1, "trips");
    assert.deepEqual(trip2.page.map((row) => row.id), [1]);
    assert.equal(trip2.page[0].dayCount, 5);
    assert.equal(trip2.page[0].stopCount, 3);
    assert.deepEqual(trip2.page[0].areas, ["Siam", "Silom", "Asok"]);
    assert.equal("days" in trip2.page[0], false);
    assert.equal(JSON.stringify(trip2).includes("private note"), false);
    ListTripsResponse.parse({ trips: trip2.page, nextCursor: trip2.nextCursor });
    assert.deepEqual(await trips("missing"), []);
  } finally {
    await client.end();
  }
});
