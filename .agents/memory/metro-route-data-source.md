---
name: Metro route data source
description: The user's instruction on replacing the prior Excel route matrix for the Metro page.
---

The user's latest 22-part Metro workbook is authoritative for supported station pairs, fare, distance, travel time, transfer count, and intermediate-stop count. Rank workbook alternatives by fewer transfers, lower fare, fewer intermediate stops, then shorter time; use its route sequence when map geometry can resolve it.

**Why:** The user explicitly replaced prior Metro route and estimate behavior with the newly supplied workbook, then approved inferring map paths for workbook pairs whose route steps cannot be drawn exactly.

**How to apply:** Rank workbook alternatives by the stated priority and use the best two distinct itineraries that map geometry can resolve. If no workbook itinerary maps, infer a path from the existing stitched map graph, label it as inferred, and warn that workbook fare, distance, time, transfers, and stops may not match. Never replace workbook metrics with graph/Google estimates.
