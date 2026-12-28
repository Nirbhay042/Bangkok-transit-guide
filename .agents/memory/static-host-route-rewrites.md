---
name: Static host route rewrites
description: Replit static deployment rewrite limits for generated route-specific SEO HTML.
---

Replit static rewrite wildcards must be the final part of the source path. A wildcard capture can be copied into the destination, but cannot have `/index.html` appended to it. For generated SEO pages with distinct HTML, use exact route-to-index.html rewrites rather than a wildcard suffix.

**Why:** The prior wildcard pattern silently failed to serve generated bus-stop pages, so sitemap URLs resolved to the SPA fallback or a 404.

**How to apply:** Keep the SEO audit checking exact rewrites for every sitemap URL. When the sitemap changes, update the static route mappings and validate the artifact TOML before publishing.
