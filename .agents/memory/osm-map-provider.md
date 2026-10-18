---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** The Bangkok guide map is Leaflet-based and scoped to Bangkok city, not the wider metro area. OpenStreetMap-derived data powers the default street map, place data, and route handoffs; a single corner toggle switches to Esri World Imagery with clear Esri and imagery-source attribution. Do not use Google Maps or require a Google Maps API key. When changing map labels or basemaps, keep existing map behavior, data, controls, and website layout unchanged. Hotel markers must come from OpenStreetMap Overpass data rather than a fabricated static hotel list.

**Why:** The user specified a keyless Bangkok map, chose satellite/aerial imagery, then clarified that the street map should remain the default with a corner switch to satellite. Esri requires provider and imagery attribution. Overpass can be slow or rate-limited, so hotel lookup must not delay use of the base map.

**How to apply:** Keep map bounds and hotel queries within Bangkok city. Use a street map by default and a single corner button to switch to satellite and back. Render map tiles independently of optional hotel lookup; keep the localized OSM label overlay, allow close zoom for detailed area/place labels, cache Overpass results, and show saved hotel pins with a clear stale-data notice if refresh fails. Preserve map controls and route behavior unless explicitly asked to change them. Use OpenStreetMap for route handoffs too.
