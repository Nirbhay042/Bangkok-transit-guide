---
name: Metro route focus
description: Expected route highlight and station-search behavior for the Bangkok metro map.
---

Do not draw the selected From-To route as a glowing or colored overlay on the map. When a route is selected, keep the surrounding map’s existing faded/dim treatment. Keep route geometry available for the route summary, fare, and endpoint locations. Each station suggestion list must stay directly below its own search input. Run route geometry only after a station is selected, not on every query keystroke.

**Why:** The user later asked to remove the From-To map highlight while keeping all other route features unchanged; earlier they also reported freezing during station search.

**How to apply:** Fade the map image when a valid route is selected, but do not render a dynamic colored route path over it. Keep route-derived endpoint markers, vertical summary, and fare behavior.

When a station pair resolves to multiple shared service lines, test each direct line candidate until its SVG geometry produces a connected route. Do not assume the first shared line key matches the branch drawn on the map.

**Why:** The rail data can combine branch services and station names can appear on more than one line; choosing the first common line can fail to produce either the route or endpoint markers.

**How to apply:** Resolve all direct line candidates in priority order and keep route edges for summaries, fares, and endpoint locations, without drawing a route overlay on the map.

Show a vertical route summary beneath the station selectors, with To at the top, From at the bottom, and each route leg colored by its actual transit line.

**Why:** The user wants a compact route overview alongside the map, with its colors matching the selected route.

**How to apply:** Derive the summary from the same resolved route edges as the map highlight; never infer or invent line colors.

When replacing the map source, recalibrate station points and route bends to that source while preserving the station-search and route-focus behavior.

**Why:** The user later explicitly requested their stitched map as the replacement, with all existing map functions retained.

**How to apply:** Follow the latest map-source direction in metro-map-reference-fidelity.md; do not carry over geometry from a different map layout.

Populate both From/To suggestions from the full user-provided station catalog, preserve Thai station aliases for search, and color station and line labels with their line’s color.

**Why:** The user supplied the station catalog and asked to see all locations with matching line colors in both controls.

**How to apply:** Merge catalog stations with fetched line data, preserve the catalog’s line/station order, deduplicate interchanges, and retain each station’s associated line colors in the search results.

When user-provided route options exist for a station pair, show that pair’s primary route first and let travelers switch to the supplied alternate; use each route’s supplied fare.

**Why:** The user provided route-specific primary and alternate paths with fares and asked for the primary to appear by default.

**How to apply:** Follow the listed line segments for map highlighting and route summaries; do not substitute a graph-shortest route for a supplied option.
