---
name: Metro route data source
description: The user's instruction on replacing the prior Excel route matrix for the Metro page.
---

The user's latest 22-part Metro workbook is authoritative for supported station pairs, route sequence, fare, distance, travel time, transfer count, and intermediate-stop count. Rank workbook alternatives by fewer transfers, lower fare, fewer intermediate stops, then shorter time; use the stitched map graph only to draw the workbook itinerary.

**Why:** The user explicitly replaced prior Metro route and estimate behavior with the newly supplied workbook, including its fares, distances, times, and station-by-station itineraries.

**How to apply:** Rank workbook alternatives by the stated priority, use the best two distinct itineraries that map geometry can resolve, and keep the top-ranked workbook record visible with an explicit no-highlight warning when none can be resolved. Never recompute workbook fares or substitute graph/Google metrics; do not draw a different path.
