---
name: Bus route data comparison
description: How to reconcile Bangkok bus stop data from external route and stop directories.
---

Compare bus stop data route by route and direction. Add only source-supported data that is missing from the current sequence; preserve existing sequences when the source is equal or less complete. Do not infer direction or order from directory-only stop names.

**Why:** The user asked to leave current route data unchanged when TransitBangkok is not more complete.

**How to apply:** Import ordered stops only when the route, direction, and sequence are explicit. Treat stop-directory names without sequence data as supplemental directory entries, not as route stops.
