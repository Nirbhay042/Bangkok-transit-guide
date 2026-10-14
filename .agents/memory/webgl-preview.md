---
name: WebGL preview fallback
description: The Replit screenshot preview cannot create WebGL contexts, so 3D scenes need a non-WebGL visual fallback.
---

**Rule:** Do not rely on WebGL as the only visual path in this project; retain a useful non-WebGL presentation.

**Why:** The Replit preview browser failed to create a WebGL context during visual verification, so a WebGL-only hero appeared blank or fell back to the old image.

**How to apply:** Feature-detect WebGL before initializing a renderer, keep a CSS/HTML fallback visible and meaningful, and distinguish preview verification of that fallback from verification of the actual WebGL scene.
