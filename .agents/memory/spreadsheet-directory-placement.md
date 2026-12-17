---
name: Spreadsheet directory placement
description: The user's placement and fidelity rules for Bangkok Eat directory spreadsheets.
---

Keep all 94 rows from the first Bangkok establishment workbook and all 400 rows from the later Bangkok places workbook in the Eat section. Preserve each row's supplied category, area, food preference, name, and description. Do not add an "unverified" badge or invent missing details.

Keep Eat cards the same width and a uniform outer height, with a taller image area. Keep all text reachable in a scrollable content column rather than clipping it.

**Why:** The user now explicitly wants fixed-height Eat cards with taller images; a previous variable-height layout did not match the requested appearance.

**How to apply:** Use a fixed card height per responsive breakpoint, let the image fill its grid row, and make the text column scroll when content exceeds the available space.

Keep the Eat filter button, but do not show listing counts or OpenStreetMap refresh/error banners. If map data cannot refresh, the spreadsheet listings should remain available without an error banner.

Do not display generated sample scores on Eat cards or empty rating placeholders on cards or map popups. Show only actual traveler review ratings when available.

**Why:** the user explicitly asked to include every row as supplied and later chose to remove generated scores and empty-state text, keeping only real traveler ratings.

**How to apply:** keep spreadsheet records alongside existing Eat data; preserve their source order and values, and use the supplied category, area, and food-preference columns for filters. Treat area names as areas, not exact street addresses.

When the user supplies image files matched to spreadsheet venues, use each matched image on its venue card instead of replacing it with a representative fallback. Keep the image available even if it is below a generic photo-resolution threshold; disclose small source images when relevant.

**Why:** the user explicitly asked for the supplied restaurant-matched photos on all imported cards; generic diet or resolution heuristics would hide those requested images.

**How to apply:** pair each venue with its unique supplied image, bypass generic food-photo replacement rules for those exact matches, and use a fallback only when the matched file is missing or cannot load.

When assigning representative photos, prioritize cards without a usable source image before reserving fallback images for cards that already have one.

**Why:** the fallback pools are finite; assigning backups to already-imaged cards first can leave source-less cards blank.

**How to apply:** allocate fallback images to source-less or filtered-source cards first, then use remaining images as backups for valid source photos.
