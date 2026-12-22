---
name: Metro route data source
description: The user's instruction on replacing the prior Excel route matrix for the Metro page.
---

Use the Metro workbook to determine supported station pairs, line choices, distance, travel time, transfer count, and intermediate-stop count. Fare comes from the exact adult station-pair matrix when available, otherwise from the user-provided formula and must be labeled as an estimate.

**Why:** The user separated route metrics from fare accuracy: verified fare tables take priority, and formulas fill only gaps.

**How to apply:** Keep the workbook's route and non-fare metrics authoritative. If its itinerary cannot be drawn, infer a path from the existing stitched map graph and clearly label the path as inferred; calculate fare for the path actually shown.
