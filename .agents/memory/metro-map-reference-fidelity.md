---
name: Metro map reference fidelity
description: How to handle station geometry when the Bangkok transit map reference is supplied as screenshots.
---

Use the user's selected map screenshot as the exact visual base; do not redraw its appearance from interpolated station points. Keep route-selection metadata and highlights as a separate SVG overlay above that image.

**Why:** The user clarified that the intended result is the screenshot's exact cloudy background, map pattern, colors, labels, and legend. Earlier schematic redraws changed the line layout and were not what they wanted.

**How to apply:** Keep the supplied screenshot intact as the map background. Validate route glow and endpoint overlays against its pixel positions; if exact interactive alignment needs source coordinates that are unavailable, explain that limitation rather than replacing the image with a new schematic map.
