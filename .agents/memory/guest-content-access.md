---
name: Public vs signed-in guide content
description: The Bangkok guide’s access rule for the homepage and destination details.
---

**Rule:** The homepage and legal/static information remain publicly readable. Sign-in is required before using the Map, trip planning, Profile, Metro route calculator/matrix, attractions, markets, hotel/food guides, and Premium pass checkout. Guest clicks and direct feature URLs must route to sign-in and return the traveler to the requested destination. Administrative access remains restricted separately. Public sign-up is open to travelers using any email address; Clerk verifies email ownership. Photo cards use the uploader's email local-part as the public username, never the full email. Only the owner may permanently delete their uploaded memory photo, and deletion requires a confirmation step.

**Why:** The user changed the guest-access rule: visitors should first see the homepage, but must sign in before using the listed guide features and account tools. The user reiterated that feature buttons must not work for guests. The sign-in redirect should preserve the selected destination.

**How to apply:** Keep the homepage, sign-in/sign-up, and legal/static information public. Every control that launches a protected feature—including route/fare controls before inputs are filled—must redirect guests to sign-in; also gate direct route entry and carry only a safe same-site destination through sign-in/sign-up. Keep payment and Premium entitlement verification server-side. Enforce photo ownership on the server for deletion and remove the corresponding stored image and likes. When checking the guest view, confirm feature links lead to sign-in and the navbar keeps sign-in/sign-up available.
