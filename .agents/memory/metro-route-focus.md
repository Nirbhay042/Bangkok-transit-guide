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

On the Timing map, tapping a station dot selects it as From first; tapping a different dot next selects To and runs the same route, fare, distance, time, and details flow as the search fields. Keep a tap distinct from a map drag so pan and zoom remain available.

**Why:** The user explicitly requested choosing both route endpoints directly from the map, with route details appearing automatically.

**How to apply:** Resolve each tap to the nearest station anchor, update the same selected-station state used by the From/To pickers, and ignore the generated click after a pointer tap or drag to prevent duplicate selections.

The Metro Info calculator must use the same station catalog, line colors, fare calculation, and selected-route state as the Timing calculator.

**Why:** The user explicitly asked for both calculators to have the same station choices and fare behavior.

**How to apply:** Keep the embedded Info calculator synchronized with the parent planner and send it the shared station list before users open either station picker.

Google Maps transit estimates are the source for distance and total journey duration for a selected station pair. Do not show spreadsheet distance/time values. Treat the duration as a transit estimate, not a live train timetable; it may include waiting, transfers, and walking. Keep fares strictly on the user's supplied line formulas.

**Why:** The user explicitly asked to replace the existing distance/time display with Google Maps values while leaving the fare formula unchanged.

**How to apply:** Request Google estimates only after both stations are selected, visibly attribute the values to Google Maps, and show them as unavailable if Google cannot return them. Never fall back to spreadsheet metrics or alter fare calculations.

Rank the primary and alternate Metro paths in this strict order: fewer interchanges, lower fare, then fewer intermediate stations. If all three tie, use map geometry only as a deterministic tie-breaker. Google duration is for the station pair, not each candidate path, so show it separately and do not use it to rank paths unless comparable route-specific times become available.

**Why:** The user explicitly chose this priority order and approved showing Google's station-pair time separately when route-specific times are unavailable.

**How to apply:** Evaluate distinct connected map paths with the supplied fare formulas; prefer a known fare over an unavailable fare only when interchange counts tie. Count ride hops excluding the origin as intermediate stops, and keep the Google transit duration separate from the path ranking.
