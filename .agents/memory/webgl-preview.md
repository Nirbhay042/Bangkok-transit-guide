---
name: WebGL preview fallback
description: The Replit screenshot preview cannot create WebGL contexts, so 3D scenes need a non-WebGL visual fallback.
---

**Rule:** Do not rely on WebGL as the only visual path in this project. For the Bangkok map, retain a Mapbox raster-tile fallback in Leaflet so the map remains visible without WebGL.

**Why:** The Replit preview browser failed to create a WebGL context during verification; Mapbox GL could not initialize, while the Mapbox raster tiles rendered successfully.

**How to apply:** Feature-detect WebGL before initializing a renderer, keep the Mapbox raster fallback and its attribution visible, and distinguish preview verification of the fallback from verification of the WebGL map.
