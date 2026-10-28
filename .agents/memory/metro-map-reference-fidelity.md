---
name: Metro map reference fidelity
description: How to handle station geometry when the Bangkok transit map reference is supplied as screenshots.
---

The user now wants the Bangkok rail map rendered natively on the page, not displayed as a screenshot. Treat supplied map screenshots as references for route layout, line colors, and station naming; the rendered map should be SVG routes, station nodes, labels, and legend. Use the high-resolution crops for label placement where available: sparse anchor interpolation made many station names collide.

**Why:** The user explicitly changed direction from preserving the screenshot to recreating the map in the website and removing the screenshot. A first native render based only on sparse route anchors crowded labels together.

**How to apply:** Use the station catalog and route colors already in the app, and preserve map zoom/pan, station search, route highlighting, and endpoint markers. Reconstruct station ordering and route bends from the user-provided screenshots; use their cropped station-label positions when available and the catalog for the remaining names. Do not embed the screenshots or use the unrelated PDF map. Keep zoom scoped to the map viewport.

The metro map intentionally omits the Chao Phraya and Tha Chin river strokes and labels; keep transit routes and station labels intact. Remove every `#bae6fa` stroke regardless of width and the matching map glyphs, not just the selectable label overlay.

**Why:** The user asked to remove both rivers and their labels from the transit map.

**How to apply:** The source reuses this pale blue for thin strokes too, so a width cutoff leaves visible residue. Remove the river-specific strokes and matching overdraws, selectable labels, and visible map glyphs regardless of fill, but retain rail lines and stations.

The Parliament House–Khru Nai southern Purple branch is omitted, while Sam Yot and its interchange remain visible.

**Why:** The user asked to remove that branch but keep Sam Yot at the intersection.

**How to apply:** Remove the southern branch and its matching backing strokes; preserve Sam Yot’s station marker, label, and intersecting transit lines.

The Orange Line from Charan Sanit Wong to Yaek Rom Klao is omitted with its route-specific station badges and labels; keep names and routes needed by other active lines.

**Why:** The user asked to remove this light yellow-orange route and its labels.

**How to apply:** Remove the Orange Line paths and matching overdraws, plus its OR codes, stop numbers, and Orange-only station names. Preserve shared station labels for remaining transit lines.
