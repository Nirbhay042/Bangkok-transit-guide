---
name: Metro map reference fidelity
description: How to handle station geometry when the Bangkok transit map reference is supplied as screenshots.
---

The user now wants the Bangkok rail map rendered natively on the page, not displayed as a screenshot. Treat supplied map screenshots as references for route layout, line colors, and station naming; the rendered map should be SVG routes, station nodes, labels, and legend. Use the high-resolution crops for label placement where available: sparse anchor interpolation made many station names collide.

**Why:** The user explicitly changed direction from preserving the screenshot to recreating the map in the website and removing the screenshot. A first native render based only on sparse route anchors crowded labels together.

**How to apply:** Use the station catalog and route colors already in the app, and preserve map zoom/pan, station search, route highlighting, and endpoint markers. Reconstruct station ordering and route bends from the user-provided screenshots; use their cropped station-label positions when available and the catalog for the remaining names. Do not embed the screenshots or use the unrelated PDF map. Keep zoom scoped to the map viewport.
