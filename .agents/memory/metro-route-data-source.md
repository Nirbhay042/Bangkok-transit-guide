---
name: Metro route data source
description: The user's rules for official verification, route-matrix authority, inferred paths, and fare preservation.
---

Use the Metro workbook to determine supported station pairs, line choices, distance, travel time, transfer count, and intermediate-stop count. Fare comes from the exact adult station-pair matrix when available, otherwise from the user-provided formula and must be labeled as an estimate.

Treat reported transit errors as claims to verify, not as facts. Check current official operator maps or data before changing route labels, transfer instructions, or fares. If an exact transfer detail cannot be verified, don't invent a walking route or duration. Only correct confirmed faults. If the user explicitly scopes a task to preserve existing fare values, keep those values and clearly disclose when the displayed map path may differ.

**Why:** The user corrected changes that were made before the reported issue was checked against official data; fare values also have a separate protected scope.

**How to apply:** Keep the workbook's route and non-fare metrics authoritative. If its itinerary cannot be drawn, infer a path from the existing stitched map graph and clearly label it. Calculate fare for that path unless the user has explicitly asked to preserve existing fare values; then state the possible mismatch.
