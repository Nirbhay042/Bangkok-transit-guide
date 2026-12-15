---
name: WebGL preview fallback
description: The Replit screenshot preview cannot create WebGL contexts, so 3D scenes need a non-WebGL visual fallback.
---

**Rule:** Do not rely on WebGL as the only visual path in this project. For the Bangkok map, retain a Mapbox raster-tile fallback in Leaflet through renderer and style transitions; only replace it after the WebGL basemap has visible features. If a selected Guide raster style fails, fall back to Mapbox Streets; if Streets fails, try Mapbox Light. Disclose whichever fallback is active.

**Why:** The Replit preview browser may report WebGL support without producing a visible map. A loaded Mapbox style is not sufficient evidence that the map rendered; replacing the raster layer too early left a blank canvas.

**How to apply:** Feature-detect WebGL, keep the Mapbox raster fallback and its attribution visible while GL initializes or changes styles, and verify that basemap features render before switching away from raster. Keep fallback errors scoped to all raster attempts failing, and distinguish fallback verification from successful 3D rendering.
