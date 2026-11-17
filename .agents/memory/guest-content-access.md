---
name: Public vs signed-in guide content
description: The Bangkok guide’s access rule for the homepage and destination details.
---

**Rule:** Guests may browse the homepage and read-only Bangkok guide pages, including hotels, food, metro, markets, attractions, and guide details. Sign-in is required for personal actions and account-specific areas such as saving places, planning trips, profile, community contributions, and photo uploads or likes. Public sign-up is open to travelers using any email address; Clerk verifies email ownership. Administrative access remains restricted separately. The traveler-photo gallery is public to browse. Photo cards use the uploader's email local-part as the public username, never the full email. Only the owner may permanently delete their uploaded memory photo, and deletion requires a confirmation step.

**Why:** The user chose public browsing with protected personal actions so visitors and search engines can read the Bangkok guide without an account. Photo contributions and likes remain account-attributed, and permanent photo deletion remains owner-only and confirmation-based.

**How to apply:** Keep guide pages and their read-only data accessible without sign-in; keep public sign-up enabled and require Clerk email verification; protect user-specific data and mutations at the action and API level. Carry a safe internal destination through Clerk sign-in/sign-up and return visitors to it after authentication. Enforce photo ownership on the server for deletion and remove the corresponding stored image and likes. When checking the guest view, confirm the navbar shows “Sign in” and “Sign up”; “Dashboard” and “Profile” mean the browser has an active signed-in session.
