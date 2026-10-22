---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** Use OpenStreetMap as the dashboard's default road map, with an optional, attributed satellite view and visible road/place labels. Keep Bangkok guide and hotel listings sourced from OpenStreetMap rather than replacing them with fabricated data. Preserve category symbols, search, routes, fullscreen, manual origin, and live location without requiring Google billing. Keep marker and route categories visually distinct with vibrant colors, even when the surrounding site palette changes.

**Why:** The user chose to avoid Google Maps billing and switch the dashboard back to OpenStreetMap.

**How to apply:** Keep place listings Bangkok-only while allowing current location and route endpoints outside Bangkok. Retain tile-provider attribution and a visible map if optional localized labels fail. Do not make Google Maps API keys or billing a prerequisite for dashboard map use. Re-theme map controls to match the site, but preserve distinct category/route hues so the legend remains scannable.
