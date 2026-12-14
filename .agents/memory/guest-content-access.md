---
name: Public vs signed-in guide content
description: The Bangkok guide’s access rule for the homepage and destination details.
---

**Rule:** The homepage, legal/static information, hotel, restaurant, market, attraction, and Metro pages are publicly readable and indexable. The Map is public and read-only for guests; signed-in users may save places. The `/plan-a-trip` landing page is public, while creating, viewing, and editing personal itineraries requires sign-in; individual trip routes remain private and `noindex`. Profiles, Premium checkout, and account-specific actions such as saving favorites, submitting ratings/reviews, and managing traveler content remain protected. New `.com` URLs are canonical and public routes belong in the sitemap; old route names redirect and stay `noindex`. Administrative access remains restricted separately. Public sign-up is open to travelers using any email address; Clerk verifies email ownership. Photo cards use the uploader's email local-part as the public username, never the full email. Only the owner may permanently delete their uploaded memory photo, and deletion requires a confirmation step.

**Why:** The user chose public, read-only access for Map and Plan a Trip so guests and search engines can discover these pages, while personal saves and itinerary data stay protected.

**How to apply:** Allow guest access to public guide pages, read-only Map browsing, and the trip-planning landing page. Gate map saves, trip records and edits, profile features, Premium checkout, and other personal writes; keep the individual trip routes `noindex`. Preserve safe return destinations through sign-in. Keep payment and Premium entitlement verification server-side. Enforce photo ownership on the server for deletion and remove the corresponding stored image and likes. Keep canonical page slugs aligned with visible labels and redirect old routes.
