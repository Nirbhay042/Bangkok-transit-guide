---
name: Bangkok map provider
description: User-specified provider and data-source rules for the Bangkok travel map.
---

**Dashboard location control:** Keep a single “Use my location” control; clicking it starts browser-based live tracking, and the same control becomes “Stop live tracking” while active. Do not add a separate start button.

**Why:** The user asked for location selection and live tracking to begin from the same action.

**How to apply:** Preserve location permission and error handling, expose a stop action on the same control, and stop the watch and heading sensors when tracking ends.

**Rule:** Google Maps JavaScript API renders the Dashboard basemap, with Google-compatible Streets, Light, Dark, Satellite, and Terrain styles. Keep Bangkok guide and hotel listings sourced from OpenStreetMap; Mapbox remains a geocoding/nearby-search source rather than the Dashboard renderer. Keep the Metro page’s vector schematic independent and unchanged. Nearby results are query-triggered: hide the card until a traveler searches “near me,” use browser-reported device coordinates and Mapbox Search Box POIs within the requested radius, and never use a city-center/demo fallback. Preserve map place selection, pins, saved places, directions, routes, and live-location controls when changing basemaps. Search-result “Pin” is a reversible map-only toggle; a distinct “Save” action may persist the place to account/profile Saved Places. Directions from a clicked map place start live tracking, wait for a fresh device fix, and route from that position. “My location” must use browser device coordinates and disclose accuracy; never substitute a guessed city or IP location. Keep the requested user-location icon, pulsing ring, and heading arrow.

**Why:** The user approved Google Maps for the Dashboard basemap while keeping the Metro vector schematic untouched. Mapbox still supports existing geocoding and nearby search, and OSM remains the source for Bangkok guide records. Earlier user instructions also established live-location, pin/save separation, and directions behavior.

**How to apply:** Keep guide listings Bangkok-only while allowing worldwide map searches, current locations, nearby searches, and route endpoints outside Bangkok. Nearby POI markers and their result cards should use the same search result set; hide both until a search is requested. If device location is denied, show a clear error rather than substituting a guessed point. Keep map-only pins independent from profile Saved Places, and let users remove saved places individually. For hotel listings without verified coordinates, search the name and address and ask the traveler to confirm a match; never assign a guessed area-centroid pin. Google’s map should handle native basemap labels and map attribution; app markers should remain limited to selected results, pins, route endpoints, and current location. Do not expose the Google or Mapbox key in chat; store it in secrets and restrict it to the needed APIs and allowed app domains. Keep route colors distinct, without adding a category-symbol legend.

**Transit routing addendum:** When Transit is selected, call the Google Routes JavaScript API and draw its returned path on the active map; never open an external Google Maps page. Request only path, distance, and duration, cache repeated route queries briefly, and restrict the browser key to allowed app domains and required APIs.
