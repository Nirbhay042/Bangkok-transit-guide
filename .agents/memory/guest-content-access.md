---
name: Public vs signed-in guide content
description: The Bangkok guide’s access rule for the homepage and destination details.
---

**Rule:** The homepage, legal/static information, and read-only hotel, food, market, attraction, and transit-information guides are publicly readable and indexable. Sign-in remains required for the Map, route calculator, trip planning, Profile, Premium pass checkout, and account-specific actions such as saving favorites, submitting ratings/reviews, and managing traveler content. Guide pages use their own `.com` canonical URLs; public guide URLs belong in the sitemap, while private routes and interactive tools remain `noindex`. Administrative access remains restricted separately. Public sign-up is open to travelers using any email address; Clerk verifies email ownership. Photo cards use the uploader's email local-part as the public username, never the full email. Only the owner may permanently delete their uploaded memory photo, and deletion requires a confirmation step.

**Why:** The user chose public, read-only guide pages so travelers and search engines can read the information without an account, while preserving sign-in for user-specific features and interactive route planning.

**How to apply:** Allow direct guest access to read-only hotel, food, market, attraction, and transit-information routes. Keep `/guide/metro` route calculations and account features gated; controls for favorites, ratings/reviews, trip planning, profiles, and Premium checkout must preserve the safe return destination through sign-in. Keep payment and Premium entitlement verification server-side. Enforce photo ownership on the server for deletion and remove the corresponding stored image and likes. When checking guest navigation, link guide cards to their public routes and protected tools to sign-in.
