---
name: Metro route focus
description: Expected route highlight and station-search behavior for the Bangkok metro map.
---

When a route is selected, dim the base map and draw only the selected transit-line segments at their line colors; never glow the route or brighten nearby unrelated lines. Keep route geometry available for the route summary, fare, and endpoint locations. Each station suggestion list must stay directly below its own search input. Run route geometry only after a station is selected, not on every query keystroke.

**Why:** A broad image reveal made neighboring lines appear bright at interchanges. The user wants only the selected lines bright and all unrelated route pixels dimmed.

**How to apply:** Fade the raster map, draw route polylines at the source line width, bridge interchange gaps using the adjacent selected line colors, and keep every selected-route station label and station dot at full brightness. Do not reveal wide image corridors.

When a station pair resolves to multiple shared service lines, test each direct line candidate until its SVG geometry produces a connected route. Do not assume the first shared line key matches the branch drawn on the map.

**Why:** The rail data can combine branch services and station names can appear on more than one line; choosing the first common line can fail to produce either the route or endpoint markers.

**How to apply:** Resolve all direct line candidates in priority order and use route edges for aligned route strokes, interchange connectors, visible station labels/dots, summaries, fares, and endpoint locations.

Show a vertical route summary beneath the station selectors, with To at the top, From at the bottom, and each route leg colored by its actual transit line.

**Why:** The user wants a compact route overview alongside the map, with its colors matching the selected route.

**How to apply:** Derive the summary from the same resolved route edges as the map highlight; never infer or invent line colors.

When replacing the map source, recalibrate station points and route bends to that source while preserving the station-search and route-focus behavior.

**Why:** The user later explicitly requested their stitched map as the replacement, with all existing map functions retained.

**How to apply:** Follow the latest map-source direction in metro-map-reference-fidelity.md; do not carry over geometry from a different map layout.

Populate both From/To suggestions from the full user-provided station catalog, preserve Thai station aliases for search, and color station and line labels with their line’s color.

**Why:** The user supplied the station catalog and asked to see all locations with matching line colors in both controls.

**How to apply:** Merge catalog stations with fetched line data, preserve the catalog’s line/station order, deduplicate interchanges, and retain each station’s associated line colors in the search results.

The user-provided route matrix is authoritative for station-pair routes and fares. Show its primary first, expose an alternate only when supplied, and use the exact adult one-way fare from that row. Resolve map paths only across the row’s listed lines and any named transfer station; if map topology cannot connect them, do not invent a substitute path, keep the supplied fare visible, and explain the map mismatch.

**Why:** The user supplied complete route-and-fare spreadsheets and explicitly rejected random or inferred routes.

**How to apply:** Use the spreadsheet as the only source for route choice and price. Load the route matrix after both stations are selected, resolve only listed line groups via the existing map graph, and preserve supplied fares even when the map geometry needs correction.

When a workbook lists a station pair in only one direction, reuse that row’s supplied fare, distance, and time for reverse-direction lookup. Do not fabricate a reversed route description or map connection.

**Why:** The route selector supports both directions, but uploaded matrices may contain a single directional row; otherwise a valid reverse search can incorrectly show “Not provided.”

**How to apply:** Add reverse metric lookup during import, preserve any explicit reverse row when present, and keep the map-mismatch warning when listed lines and transfers do not connect.
