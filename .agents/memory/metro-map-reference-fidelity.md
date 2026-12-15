---
name: Metro map reference fidelity
description: Latest map-source direction and preserving station labels while removing a map-image background.
---

Preserve the stitched transit network's geometry, station positions, names, and original route palette. The full Metro pan/zoom viewport must use one solid dark navy background; increase route saturation/brightness and line opacity, brighten white English/Thai labels, and keep large hollow route-colored station rings with dark centers. Selected From/To stations emit staggered route-colored water-wave ripples. Keep all map functions intact: map-only zoom/pan, station-name popups, selectable/copyable text, From/To highlighting, and endpoint pointers at mapped station positions.

**Why:** The user clarified that the uniform background must cover the entire zoomable area, and that route colors and station rings should match the supplied transit-map screenshot; they later requested stronger route and white-label intensity. The original stitched-map palette already matches the reference.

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
