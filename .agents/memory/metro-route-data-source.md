---
name: Metro route data source
description: The user's instruction on replacing the prior Excel route matrix for the Metro page.
---

The user's latest 22-part Metro workbook is authoritative for supported station pairs, fare, distance, travel time, transfer count, and intermediate-stop count. Rank workbook candidates by fewer transfers, lower fare, fewer intermediate stops, then shorter time, but show only the top-ranked recommended route.

**Why:** The user explicitly replaced prior Metro route and estimate behavior with the newly supplied workbook, approved inferring map paths for workbook pairs whose route steps cannot be drawn exactly, and later asked to stop showing alternate paths.

**How to apply:** Select the first candidate after applying the stated priority. If its workbook itinerary cannot map, infer a path from the existing stitched map graph and label it as inferred, while keeping the selected workbook metrics. Never calculate or present another workbook itinerary as an alternate, and never replace workbook metrics with graph/Google estimates.
