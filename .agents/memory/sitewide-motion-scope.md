---
name: Site-wide motion scope
description: The Bangkok guide's 3D direction applies to the whole frontend, not just its hero scene.
---

**Rule:** Interpret “3D website” for this project as site-wide scroll-triggered depth animations and interactive feedback on controls and links, not only a 3D model or hero illustration.

**Why:** The user explicitly corrected the earlier model-only interpretation and asked for animations while scrolling and on every button across the frontend. A mobile About-page preview also showed that static copy can remain hidden when an intersection observer does not reveal it.

**How to apply:** Keep motion reusable across all routes, include dynamic content, preserve existing page behavior, and respect reduced-motion preferences. Treat motion as progressive enhancement: key static information must remain visible if an intersection observer misses it. For in-page anchors, account for global scroll padding and route-start scroll resets; native fragment scrolling can leave a section below the intended viewport.
