---
name: Metro route focus
description: Expected route highlight and station-search behavior for the Bangkok metro map.
---

For the Bangkok transit planner, glow only the map segment between the selected From and To stations, not the full line. Show both endpoints with pin markers whose tips land on the exact mapped station points, plus station-name callouts. Each station suggestion list must stay directly below its own search input. Run route geometry only after a station is selected, not on every query keystroke.

**Why:** The user corrected whole-line glow and misplaced suggestions, then reported the page freezing during station search; route geometry work must not block typing.

**How to apply:** Preserve these interaction expectations when changing the transit map, station search, or route planner. Derive the pin-tip positions from the selected route geometry anchors and keep labels visually connected to each pin.

When a station pair resolves to multiple shared service lines, test each direct line candidate until its SVG geometry produces a connected route. Do not assume the first shared line key matches the branch drawn on the map.

**Why:** The rail data can combine branch services and station names can appear on more than one line; choosing the first common line can fail to produce either the route or endpoint markers.

**How to apply:** Resolve all direct line candidates in priority order, render only the first geometrically valid route, and use that route’s colors for its segment and endpoint markers.

Keep selected-route paths and endpoint markers inside the SVG markup React renders; do not append unmanaged SVG nodes after render.

**Why:** A later React render rewrites `dangerouslySetInnerHTML`, silently removing route nodes that were manually appended to the live SVG.

**How to apply:** Calculate geometry from the attached SVG, serialize the selected overlays into the SVG markup state, and render that complete markup through React.

Keep selected routes visually continuous across fragmented SVG paths and line transfers.

**Why:** Separate route segments and interchange platforms can have slightly different coordinates, making a valid multi-leg selection look broken.

**How to apply:** Follow traversal order and connect adjacent segment endpoints where their map coordinates differ, while retaining each transit line’s own color.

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
