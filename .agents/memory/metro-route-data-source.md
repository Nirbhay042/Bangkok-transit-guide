---
name: Metro route data source
description: The user's instruction on replacing the prior Excel route matrix for the Metro page.
---

Do not use the previously supplied Excel route matrix for Metro station options, route choice, or fare display. Use the drawn map's connected route graph for routing, and use new route or station data only when the user supplies it. If distance or travel duration is not present in the active source, show it as unavailable rather than falling back to the old spreadsheets.

**Why:** The user explicitly replaced the Excel matrix as the source of truth and said new map data would follow.

**How to apply:** Keep station choices and route finding tied to the current map data while awaiting the replacement dataset; do not reintroduce the old route files for fallback values.
