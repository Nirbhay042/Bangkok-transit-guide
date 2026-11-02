---
name: Metro route focus
description: Expected route highlight and station-search behavior for the Bangkok metro map.
---

When a route is selected, keep the original map route artwork and reveal only the connected path between the selected stations at full brightness; dim the rest of the map. Keep every station label along that path readable by revealing its original map pixels, not by redrawing a restyled text copy. Do not brighten neighboring unrelated lines. Keep route geometry available for the route summary and endpoint locations. Each station suggestion list must stay directly below its own search input. Run route geometry only after a station is selected, not on every query keystroke.

**Why:** The user wants the route and labels to remain part of the original map artwork, with unrelated map content dimmed rather than separate route and label redraws.

**How to apply:** Use map route geometry to reveal the selected path and masked source-image pixels for its station labels; keep unrelated paths and labels dim, especially at interchanges.

When a station pair resolves to multiple shared service lines, test each direct line candidate until its SVG geometry produces a connected route. Do not assume the first shared line key matches the branch drawn on the map.

**Why:** The rail data can combine branch services and station names can appear on more than one line; choosing the first common line can fail to produce either the route or endpoint markers.

**How to apply:** Resolve all direct line candidates in priority order and use route edges for aligned route strokes, interchange connectors, visible station labels/dots, summaries, fares, and endpoint locations.

Show a vertical route summary beneath the station selectors, with To at the top, From at the bottom, and each route leg colored by its actual transit line.

**Why:** The user wants a compact route overview alongside the map, with its colors matching the selected route.

**How to apply:** Derive the summary from the same resolved route edges as the map highlight; never infer or invent line colors.

When replacing the map source, recalibrate station points and route bends to that source while preserving the station-search and route-focus behavior.

**Why:** The user later explicitly requested their stitched map as the replacement, with all existing map functions retained.

**How to apply:** Follow the latest map-source direction in metro-map-reference-fidelity.md; do not carry over geometry from a different map layout.

Filter From/To suggestions to station pairs present in the supplied route sheets; after choosing one endpoint, only show its supported counterpart stations. Preserve Thai aliases for searching supported stations and color station and line labels with their line’s color.

**Why:** The route sheets cover fewer stations and pairs than the full map catalog, and the user chose to avoid selections that cannot return workbook fare, distance, and time.

**How to apply:** Build available station/pair choices from the route matrix, intersect them with the station catalog, preserve catalog order and Thai aliases, and never fabricate metrics for unsupported pairs.

The 37 user-provided route workbooks are authoritative for fare, distance, and time. For each station pair, use the candidate with the smallest supplied distance and retain that candidate's exact fare and time. Do not show an alternate-route control.

**Why:** The user supplied the route matrix and expects those exact values, not estimates based on the map.

**How to apply:** Compare duplicate and primary/alternate candidates by supplied distance, keep the matching fare/time from the selected record, and try to resolve its listed route on the map. If the listed path cannot align with the map, show the map graph's shortest connected path while continuing to show the workbook's fare, distance, and time. Never calculate or estimate these values from map geometry.

When a workbook lists a station pair in only one direction, reuse that row’s supplied fare, distance, and time for reverse-direction lookup. Do not fabricate a reversed route description or map connection.

**Why:** The route selector supports both directions, but uploaded matrices may contain a single directional row; otherwise a valid reverse search can incorrectly show “Not provided.”

**How to apply:** Add reverse metric lookup during import and preserve any explicit reverse row when present. If no map path can be resolved after the map-shortest fallback, say so without replacing workbook values.
