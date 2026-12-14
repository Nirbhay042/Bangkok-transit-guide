---
name: Metro fare policy
description: Fare accuracy and coverage rules for the Bangkok route planner.
---

Use the fare value on the user's latest Metro route workbook for each selected route. Do not recalculate it from the previous line formulas, station count, or distance.

**Why:** The user explicitly asked to replace the Metro calculator fare with the exact fare shown in the newly supplied route workbook.

**How to apply:** Read the fare from the same directed workbook route record used for the displayed itinerary, including when the traveler switches to the alternate route.
