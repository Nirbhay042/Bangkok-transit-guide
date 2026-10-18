---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** Use Google Maps JavaScript as the dashboard basemap, with roadmap as the default and a corner toggle to Google hybrid satellite. Keep Bangkok guide and hotel listings sourced from OpenStreetMap rather than replacing them with fabricated data. Keep category symbols distinct and retain route, search, fullscreen, manual-origin, and live-location controls.

**Why:** The user approved a full interactive Google Maps replacement and provided a Maps Platform key after previously using OpenStreetMap and Esri.

**How to apply:** Restrict the browser key to the guide’s website referrers and required Google Maps APIs; never print or inspect its value in tools or chat. Keep place listings Bangkok-only while allowing current location and route endpoints outside Bangkok. Google hybrid provides satellite imagery with labels. Preserve OSM as the place-data source unless the user requests a different source.
