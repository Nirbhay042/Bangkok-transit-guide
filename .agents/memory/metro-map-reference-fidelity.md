---
name: Metro map reference fidelity
description: How to handle station geometry when the Bangkok transit map reference is supplied as screenshots.
---

Use the user's selected map screenshot as the exact visual base; do not redraw its appearance from interpolated station points. Keep route-selection metadata and highlights as a separate SVG overlay above that image.

**Why:** The user clarified that the intended result is the screenshot's exact cloudy background, map pattern, colors, labels, and legend. Earlier schematic redraws changed the line layout and were not what they wanted.

**How to apply:** Keep the supplied screenshot intact as the map background. Add readable label overlays only from station names visible in the user's zoomed crops, section by section; do not guess names for areas not yet supplied. The supplied vector PDF has a different layout; do not substitute it for this map. Keep wheel/pinch zoom scoped to the map viewport, never disable webpage zoom globally. Validate route glow and endpoint overlays against pixel positions; if exact alignment needs unavailable coordinates, explain that rather than replacing the map with a new schematic.
