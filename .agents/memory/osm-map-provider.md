---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Dashboard location control:** Keep a single “Use my location” control; clicking it starts browser-based live tracking, and the same control becomes “Stop live tracking” while active. Do not add a separate start button.

**Why:** The user asked for location selection and live tracking to begin from the same action.

**How to apply:** Preserve location permission and error handling, expose a stop action on the same control, and stop the watch and heading sensors when tracking ends.

**Map provider and scope:** MapLibre with OpenFreeMap is the Dashboard’s primary renderer for Streets, Light, and Dark. Keep Google Maps as the Satellite/Terrain renderer and fallback; do not remove its integration or credentials without explicit approval. Keep the Metro page’s schematic independent and unchanged. Dashboard search, reverse geocoding, nearby lookup, and map-place lists use Geoapify through the server; driving and walking use Valhalla, and transit uses MOTIS only when privately hosted and backed by verified GTFS. Public demo endpoints are not unlimited production services.

**Why:** The user selected Geoapify for server-side map search and place lookups after the shared public Photon/Overpass endpoints produced 502s. Geoapify's name-filtered Places requests stalled for some real Bangkok searches, so category searches must first geocode the text and then query nearby places by category. The user also selected the open-source Dashboard renderer and required Google to remain available for Satellite/Terrain and fallback.

**How to apply:** Keep map search worldwide with a Bangkok bias, but limit curated guide records to Bangkok. Keep Geoapify credentials server-only and display required Geoapify/OpenStreetMap attribution. Do not use Google Places content with the non-Google MapLibre map. Category filters must use valid Geoapify category IDs and geocode the text before querying nearby matching places; avoid name-filtered Places searches. Route and nearby results must come from their selected backend services; never substitute straight-line routes, guessed locations, schedules, or fares. Show clear provider-failure states. Preserve route colors and avoid adding a category-symbol legend.

**Guide map renderer:** Keep the `/guide` map limited to Bangkok for both signed-in and guest travelers. Mapbox is the only visible basemap; 2D raster tiles are the reliable default, and the 3D toggle enables Mapbox GL buildings and terrain. Keep OpenStreetMap/Overpass place data, Geoapify search/nearby data, and the existing routing services as background sources for markers and route overlays. Do not render MapLibre or Google Maps as alternate visible maps on this page; keep Dashboard behavior unchanged.

**Why:** The user explicitly wants Mapbox as the main and only visible map on Guide, with useful existing map data integrations running behind it.

**How to apply:** Constrain the Guide map camera, displayed places, and search results to the Bangkok bounds. Keep 2D Mapbox raster tiles available when WebGL is unavailable; use Mapbox GL for the optional 3D buildings-and-terrain view and never fall back to another visible provider.

**Guide map interaction design:** Keep `/guide` in its existing site-page layout with the normal header and page content; the map stays embedded at its usual bounded height, not stretched across the entire page. Preserve Google Maps-like search, place details, directions, live location, layers, and category controls. Use reduced wheel/trackpad sensitivity and smaller zoom steps. Keep the confirmed Hotel, Restaurant, and Metro symbols; render category markers large, high-contrast, and color-coded. Keep the map uncluttered by default; search and category filters reveal curated Guide markers. Mapbox remains the only visible basemap.

**Why:** The user confirmed the current Hotel, Restaurant, and Metro symbols are their chosen icons, then asked for those symbols to stand out clearly instead of being lost on the map.

**How to apply:** On `/guide`, keep the map inside the existing page container and preserve search suggestions, place details, routing, live tracking, layers, and category filters. Selecting a category should fit the camera to its results. Category filters should reveal recognizable symbol markers, group dense nearby pins into clickable clusters, and avoid persistent place-name cards on the map. Scope zoom, grouping, and symbol styling to the Mapbox Guide map; do not change unrelated pages or their map behavior.

**Production provider diagnostics:** Keep provider failures distinguishable in logs using bounded failure kinds, upstream status, and allowlisted network error codes. Never log provider URLs containing API keys or raw user queries.

**Why:** Production map requests returned 502s while Preview requests succeeded, but the production logs did not preserve the underlying network or response-parsing failure.

**How to apply:** For external map providers, classify timeout, network, invalid-response, and upstream failures separately; retry only known transient network codes with a strict bound. Recheck production logs after publishing before claiming the issue is resolved.

**Location behavior:** Keep a single “Use my location” control; clicking it starts browser-based live tracking, and the same control becomes “Stop live tracking” while active. Do not add a separate start button. Preserve permission/error handling and stop the watch and heading sensors when tracking ends. Nearby results are query-triggered; use browser device coordinates and the requested radius, never a city-center or IP-location fallback. Search-result “Pin” is a reversible map-only toggle; “Save” may persist the place to account/profile Saved Places. Directions from a clicked map place start live tracking, wait for a fresh device fix, and route from that position. “My location” must disclose accuracy and keep the user-location icon, pulsing ring, and heading arrow.

**Transit policy:** Enable MOTIS schedules only after verifying the selected feed’s source, validity window, stops, transfers, line coverage, and service health. If data or the private service is unavailable, clearly say transit routing is unavailable. Do not invent schedules, fares, or live delay information.

**Why:** These location interactions were existing Dashboard behavior and the user’s map-system prompt forbids fabricating transit information.

**How to apply:** Preserve tracking, pin/save separation, route, and selection behavior during renderer changes; keep transit status tied to verified data and a reachable MOTIS instance.
