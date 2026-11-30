---
name: Pagination contracts
description: Cursor precision and API generator pitfalls for paged lists.
---

Preserve PostgreSQL timestamp precision in pagination cursors rather than round-tripping cursor boundaries through JavaScript dates.

**Why:** PostgreSQL timestamps can contain microseconds; JavaScript dates truncate to milliseconds, causing skipped or duplicated rows even with an ID tie-breaker.

**How to apply:** Keep a raw timestamp representation for the cursor and compare it as a database timestamp alongside the stable ID. Scope cursors to their list/filter context.

When an operation has both path and query parameters, explicitly resolve any generated validator/type barrel export collision rather than renaming the operation.

**Why:** The API generator can use the same exported name for the path validator and query-parameter type. Renaming the operation merely renames the collision.

**How to apply:** Disambiguate the public validator export outside generated files, and regenerate from the source contract as usual.
