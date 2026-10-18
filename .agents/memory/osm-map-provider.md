---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** The Bangkok guide map is Leaflet-based and scoped to Bangkok city, not the wider metro area. OpenStreetMap-derived data powers its street map, place data, and route handoffs; the selected satellite view uses Esri World Imagery with clear Esri and imagery-source attribution. Do not use Google Maps or require a Google Maps API key. When changing map labels or basemaps, keep existing map behavior, data, controls, and website layout unchanged. Hotel markers must come from OpenStreetMap Overpass data rather than a fabricated static hotel list.

**Why:** The user specified a keyless Bangkok map and later chose satellite/aerial imagery while keeping the existing map features. Esri requires provider and imagery attribution. Overpass can be slow or rate-limited, so hotel lookup must not delay use of the base map.

**How to apply:** Keep map bounds and hotel queries within Bangkok city. Render map tiles independently of optional hotel lookup; keep the street-map mode, localized OSM label overlay, cache Overpass results, and show saved hotel pins with a clear stale-data notice if refresh fails. Preserve map controls, route behavior, features, and page layout unless explicitly asked to change them. Use OpenStreetMap for route handoffs too.
