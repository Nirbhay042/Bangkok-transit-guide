---
name: OpenAPI path UUID validation
description: Keep generated OpenAPI path schemas compatible with the workspace's Zod types.
---

For UUID path parameters, use a bounded string in the OpenAPI schema and validate its UUID format explicitly in the server route instead of generating `zod.coerce.string().uuid()`.

**Why:** Orval generated a coerced-string UUID validator that failed the workspace TypeScript check; bounded strings plus server-side UUID validation keep generated contracts compatible without weakening route validation.

**How to apply:** When adding UUID path parameters through `lib/api-spec/openapi.yaml`, use length constraints and call a shared UUID validator before database access.
