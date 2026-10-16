---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** The Bangkok guide map is Leaflet-based, uses OpenStreetMap-derived data, and is scoped to Bangkok city, not the wider metro area. Do not use Google Maps or require a Google Maps API key. When changing map labels, keep all existing map behavior, data, controls, and website layout unchanged. Hotel markers must come from OpenStreetMap Overpass data rather than a fabricated static hotel list.

**Why:** The user supplied an explicit OSM/keyless map specification, narrowed the visible area to Bangkok only, and repeatedly asked that English map names not change anything else. Overpass can be slow or rate-limited, so hotel lookup must not delay use of the base map.

**How to apply:** Keep map bounds and hotel queries within Bangkok city. Render the base map independently of the optional hotel lookup; use English OSM name tags where available, cache Overpass results, and show saved hotel pins with a clear stale-data notice if refresh fails. Preserve map controls, route behavior, features, and page layout unless explicitly asked to change them. Use OpenStreetMap for route handoffs too.
