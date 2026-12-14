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

Filter Metro Info From/To suggestions to station pairs present in the latest supplied Metro workbook; after choosing one endpoint, only show its supported counterpart stations. Preserve Thai aliases for searching supported stations and color station and line labels with their line’s color.

**Why:** The user wants the workbook's own station coverage and route details, without fabricated metrics for unsupported station pairs.

**How to apply:** Build available station/pair choices from the latest workbook, intersect them with the station catalog, preserve catalog order and Thai aliases, and never fabricate metrics for unsupported pairs.

On the Timing map, tapping a station dot selects it as From first; tapping a different dot next selects To and runs the same route, fare, distance, time, and details flow as the search fields. Keep a tap distinct from a map drag so pan and zoom remain available.

**Why:** The user explicitly requested choosing both route endpoints directly from the map, with route details appearing automatically.

**How to apply:** Resolve each tap to the nearest station anchor, update the same selected-station state used by the From/To pickers, and ignore the generated click after a pointer tap or drag to prevent duplicate selections.

The Metro Info calculator must use the same station catalog, line colors, fare calculation, and selected-route state as the Timing calculator.

**Why:** The user explicitly asked for both calculators to have the same station choices and fare behavior.

**How to apply:** Keep the embedded Info calculator synchronized with the parent planner and send it the shared station list before users open either station picker.

Use the selected workbook route's distance and journey time; do not request or substitute Google Maps estimates on the Metro route calculator.

**Why:** The user asked that route, fare, distance, and time all match the supplied workbook.

**How to apply:** Keep primary and alternate metrics attached to their exact workbook records and label the time as an estimate, not a live timetable.

Rank workbook alternatives in this strict order: fewer interchanges, lower workbook fare, fewer intermediate stations, then shorter workbook time. Use distance only to break a complete tie.

**Why:** The user selected transfers, fare, stops, and time in that priority order; the workbook now provides candidate-specific values for each.

**How to apply:** Sort the workbook's distinct route records by the selected priority, then draw their ordered station paths on the stitched map without replacing workbook metrics.

If no workbook itinerary for a supported pair can be drawn on the map, show a shortest path inferred from the existing map graph and clearly flag that its path may not match workbook metrics. Do not alter those workbook metrics.

**Why:** The user approved inferring missing map paths after confirming that all workbook stations already exist in the map, while keeping workbook fares, distances, and times.

**How to apply:** Use the map graph only for route geometry on these mismatched pairs; label the path as inferred and do not present it as the workbook itinerary.
