---
name: Metro map reference fidelity
description: Latest map-source direction and preserving station labels while removing a map-image background.
---

Preserve the stitched transit network's geometry, station positions, names, and original route palette. The latest Metro Timing reference uses a uniform pale-gray map with a separate From/To route rail on desktop and a stacked panel on phones. Clicking the first station dot sets From; clicking the next sets To. Selected stations emit staggered water-wave rings, without endpoint speech bubbles. Keep route and English/Thai label contrast high, and leave the Info article background and shared navbar unchanged.

**Why:** The user replaced the earlier dark-canvas direction with a route-planner demo recording, while reiterating that the Info article and shared navbar must not change.

**How to apply:** Scope the light layout and color changes to the Timing page. Keep station-click routing, map-only zoom/pan, selectable/copyable text, and From/To highlighting intact. Calibrate each line's station positions and bends against the latest raster; do not reuse coordinates from another map or reapply old PDF-specific removals automatically.

On Metro Timing, the From/To station suggestion list must open as an overlay directly below the focused input without expanding or auto-scrolling the rest of the page.

**Why:** The user wants only the station list to open; shifting the surrounding page moves the map and route controls unnecessarily.

**How to apply:** Anchor the dropdown below its field, constrain scrolling inside the list, and verify the page and search-panel dimensions stay unchanged when either field opens.

Sparse small station labels need special care during background removal. General image cutouts can erase most labels even when they retain colored routes; a single global brightness threshold also loses faded labels.

**Why:** Both approaches lost labels on the stitched map; separating local background contrast preserved them. Changing image dimensions would also invalidate station calibration.

**How to apply:** Inspect the processed map composited on the page background, including faint lower-map labels. Preserve the original image dimensions and use local contrast as well as route color when separating foreground from background.

OCR label-box centers are not station-dot coordinates. Using them directly as route nodes makes path overlays drift away from the colored tracks.

**Why:** The station names are often offset from their dots; an overlay built from label centers visibly crossed unrelated map areas.

**How to apply:** Use OCR to identify names only. Calibrate route nodes to the visible station dots and verify each route-color overlay on the supplied raster before enabling it.

Spreadsheet route descriptions may be generic and omit every transit-line name; draw the shortest connected path from the calibrated map graph, while taking fare, distance, and time only from the supplied route record.

**Why:** 833 supplied route descriptions do not identify a line, even though their fare, distance, and time are present. Route text parsing alone therefore leaves valid map routes blank.

**How to apply:** For selected From/To stations, compute map geometry from the map graph and show the matching spreadsheet metrics; do not invent missing metric values.
