---
name: Metro map reference fidelity
description: How to handle station geometry when the Bangkok transit map reference is supplied as screenshots.
---

Treat the supplied screenshots as visual references, not as exact coordinate data. A manually redrawn SVG can match the clouded background, route colors, and broad station layout, but interpolated station positions are schematic.

**Why:** Raster screenshots do not expose the underlying vector paths or station coordinates, so claiming an exact trace would be misleading.

**How to apply:** For exact placement, use a verified vector map or official station geometry; otherwise clearly describe the redraw as approximate and keep route/station behavior testable.
