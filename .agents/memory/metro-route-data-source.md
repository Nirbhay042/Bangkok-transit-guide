---
name: Metro route data source
description: The user's instruction on replacing the prior Excel route matrix for the Metro page.
---

Use the connected map graph as the source of truth for Metro route geometry. Show the shortest connected path first and, when one exists, the next distinct shortest path as the alternate. Calculate each route's fare from the user's supplied line formulas; never use spreadsheet fare or route patterns to select the map path.

**Why:** The user replaced the prior Excel matrix as the route source and wants the alternate to be the map graph's second-shortest path with its fare computed from the supplied formulas.

**How to apply:** Keep station choices and primary/alternate route geometry tied to the current map graph. Do not restore the old spreadsheet route matrix as a fallback. If distance or travel duration has no current source, show it as unavailable rather than inventing a value.
