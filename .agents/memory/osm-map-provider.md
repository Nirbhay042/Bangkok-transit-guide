---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Rule:** The Bangkok guide map uses Leaflet with standard OpenStreetMap tiles and is scoped to Bangkok city, not the wider metro area. Do not use Google Maps or require a Google Maps API key. Hotel markers must come from OpenStreetMap Overpass data rather than a fabricated static hotel list.

**Why:** The user supplied an explicit map specification requiring OSM and a keyless setup, with live, attributed hotel facts, and later narrowed the visible area to Bangkok only.

**How to apply:** Keep map bounds and hotel queries within Bangkok city. Keep hotel names, stars, addresses, and links tied to OSM tags; use English OSM name tags when available, cache Overpass results, and handle rate limits/timeouts. Use OpenStreetMap for route handoffs too.
