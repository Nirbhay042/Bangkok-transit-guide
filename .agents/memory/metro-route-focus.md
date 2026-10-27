---
name: Metro route focus
description: Expected route highlight and station-search behavior for the Bangkok metro map.
---

For the Bangkok transit planner, glow only the map segment between the selected From and To stations, not the full line. Show the names of both endpoint stations in map popups. Each station suggestion list must stay directly below its own search input. Run route geometry only after a station is selected, not on every query keystroke.

**Why:** The user corrected whole-line glow and misplaced suggestions, then reported the page freezing during station search; route geometry work must not block typing.

**How to apply:** Preserve these interaction expectations when changing the transit map, station search, or route planner.
