---
name: Bus page back navigation
description: Reliable Back behavior for bus pages in the embedded preview and direct-entry routes.
---

Use the app's tracked Wouter route history for bus Back controls. Preserve path and query parameters when returning to the previous in-app page. When the user opens a bus page directly with no tracked app route, replace it with a safe bus fallback rather than trusting `window.history.length`.

**Why:** Browser history length can include the preview container's own entries, so native Back may leave the app instead of returning to the previous in-app page.

**How to apply:** Keep the route tracker mounted under the app router and update it for both Wouter navigation and browser `popstate` changes.
