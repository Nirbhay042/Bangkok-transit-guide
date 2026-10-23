---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** Use Mapbox GL JS as the dashboard's primary renderer, with localized labels, Mapbox Standard themes, optional Mapbox Studio styles, 3D buildings/terrain, and clustered guide-place markers. Retain Mapbox raster tiles in the Leaflet fallback only when WebGL is unavailable; never silently fall back to OpenStreetMap. Keep Bangkok guide and hotel listings sourced from OpenStreetMap rather than replacing them with fabricated data. Preserve category symbols, search, routes, fullscreen, manual origin, and live location. “My location” must use the browser's device-reported coordinates, focus that pin directly, and disclose reported accuracy; never substitute a guessed city or IP-based location. Show a distinct landmark pin for a manually selected route start and keep the blue GPS symbol for device location.

**Why:** The user selected Mapbox and approved Mapbox GL JS as the primary map engine to enable its native 3D, vector rendering, custom styling, and large marker-set clustering; OpenStreetMap remains the guide and routing data source.

**How to apply:** Keep guide listings Bangkok-only while allowing worldwide map searches, current locations, and route endpoints outside Bangkok. A selected search result should open its own map area, not keep the viewport fitted to the user's origin. For hotel listings without verified coordinates, search the name and address in Bangkok and let the traveler confirm a matching result; never assign a guessed area-centroid pin. Do not expose the token in chat; use a public token with restricted app domains. Retain Mapbox and OpenStreetMap attribution and keep a visible Mapbox raster map when WebGL is unavailable. Re-theme map controls to match the site, but preserve distinct category/route hues so the legend remains scannable.
