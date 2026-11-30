---
name: API server Zod runtime
description: Keep Zod's runtime classes consistent when building the API server bundle.
---

Keep `zod` and `zod/*` external to the API server esbuild bundle, and keep Zod as a direct API-server dependency.

**Why:** Bundled Zod v4 coercion schemas failed during server startup with a non-constructor error; the external package resolved correctly and the health endpoint then returned successfully.

**How to apply:** If changing API-server bundling or dependency boundaries, retain the external Zod imports and verify both server startup and `/api/healthz`.
