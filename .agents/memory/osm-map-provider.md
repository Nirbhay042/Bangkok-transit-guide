---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** Use Mapbox Streets and Satellite Streets as the dashboard basemaps, with localized labels and the required Mapbox logo and attribution. Use Mapbox raster tiles only as a non-WebGL fallback; never silently fall back to OpenStreetMap. Keep Bangkok guide and hotel listings sourced from OpenStreetMap rather than replacing them with fabricated data. Preserve category symbols, search, routes, fullscreen, manual origin, and live location. Keep marker and route categories visually distinct with vibrant colors, even when the surrounding site palette changes.

**Why:** The user approved switching the dashboard basemap to Mapbox after being told it requires a public access token and may incur usage charges; OpenStreetMap remains the guide and routing data source.

**How to apply:** Keep place listings Bangkok-only while allowing current location and route endpoints outside Bangkok. Do not expose the token in chat; use a public token with restricted app domains. Retain Mapbox and OpenStreetMap attribution and keep a visible Mapbox raster map when WebGL is unavailable. Re-theme map controls to match the site, but preserve distinct category/route hues so the legend remains scannable.
