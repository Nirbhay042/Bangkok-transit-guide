---
name: Metro map reference fidelity
description: Latest map-source direction and preserving station labels while removing a map-image background.
---

Preserve the stitched transit network's geometry, station positions, and names, but render the Metro page with a dark navy map background, high-contrast route colors, and hollow route-colored station rings with dark centers, following the user's latest visual reference. All map functions must remain intact: map-only zoom/pan, station-name popups, selectable/copyable text, From/To highlighting, and endpoint pointers at the mapped station positions.

**Why:** The user first chose the stitched map geometry and later asked for a clearer dark treatment inspired by a transit-map screenshot. Geometry and station positions remain authoritative; visual line colors may use the brighter palette for contrast.

**How to apply:** Calibrate each line's station positions and bends against the latest raster; a single proportional resize may not align every line. Verify the route-color overlays and endpoint dots on the supplied image. Do not reuse coordinates from another map or reapply old PDF-specific removals automatically. Keep zoom scoped to the map viewport.

Sparse small station labels need special care during background removal. General image cutouts can erase most labels even when they retain colored routes; a single global brightness threshold also loses faded labels.

**Why:** Both approaches lost labels on the stitched map; separating local background contrast preserved them. Changing image dimensions would also invalidate station calibration.

**How to apply:** Inspect the processed map composited on the page background, including faint lower-map labels. Preserve the original image dimensions and use local contrast as well as route color when separating foreground from background.

OCR label-box centers are not station-dot coordinates. Using them directly as route nodes makes path overlays drift away from the colored tracks.

**Why:** The station names are often offset from their dots; an overlay built from label centers visibly crossed unrelated map areas.

**How to apply:** Use OCR to identify names only. Calibrate route nodes to the visible station dots and verify each route-color overlay on the supplied raster before enabling it.

Spreadsheet route descriptions may be generic and omit every transit-line name; draw the shortest connected path from the calibrated map graph, while taking fare, distance, and time only from the supplied route record.

**Why:** 833 supplied route descriptions do not identify a line, even though their fare, distance, and time are present. Route text parsing alone therefore leaves valid map routes blank.

**How to apply:** For selected From/To stations, compute map geometry from the map graph and show the matching spreadsheet metrics; do not invent missing metric values.
