---
name: Mobile-first guide UI
description: The Bangkok travel guide's mobile priority and visual-preservation rule.
---

This website is mainly for mobile. When changing the design, preserve the current design. The signed-in Map page should use the supplied homepage's visual theme and keep the map first; do not restore the removed welcome card or wrap the map in a separate white card. On the Metro page, the route-details sheet must remain visible after a drag: dragging down expands it, dragging up collapses it, and neither gesture should disable map pan or zoom. Admin and Premium page headers should reuse the existing Map/Hotels planner navigation arrangement rather than use a one-off layout. Show icon-only direct links for Hotels, Metro, Restaurants, Markets, and Attractions at the bottom of those mobile guide pages; keep desktop footer links intact.

**Why:** the user explicitly prioritized mobile, asked for the Map page to match the homepage, asked to remove the welcome card and separate map card, has repeatedly reported that the Metro route-details sheet disappears during mobile dragging, corrected the Admin/Premium nav to match Map/Hotels pages, and requested icon-only bottom links across the five guide pages.

**How to apply:** Prioritize phone-width layouts, retain the homepage's colors and typography, reuse existing planner-shell header classes for Admin/Premium, separate drag handling from synthetic click handling, keep map interactions intact, avoid adding the removed cards back, and preserve the icon-only guide bottom nav without obscuring page content or the install prompt.
