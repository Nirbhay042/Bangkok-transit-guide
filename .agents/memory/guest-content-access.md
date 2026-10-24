---
name: Public vs signed-in guide content
description: The Bangkok guide’s access rule for the homepage and destination details.
---

**Rule:** Public visitors should see the homepage feature names and a generic visual preview only. Hotel, food, metro, street, popular-place, map, trip, community, profile, and shared-trip features belong behind Clerk sign-in. The traveler-photo gallery is public to browse; uploading photos and liking them require sign-in. Clicking a protected traveler feature should offer both sign-in and sign-up, then return the user to that feature after authentication.

**Why:** The user repeatedly clarified that guest visitors should see only features and that actual Bangkok details should appear after sign-in, then explicitly asked that anyone be able to browse traveler photos. Sign-in remains necessary for contributions and likes so they can be attributed to an account.

**How to apply:** Keep the homepage and feature directory public, and allow public reads only on the traveler-photo gallery. Protect uploads, likes, and other traveler feature routes from both clicks and direct URLs, including shared-trip links. Carry a safe internal destination through Clerk sign-in/sign-up and open it after authentication. When checking the guest view, confirm the navbar shows “Sign in” and “Sign up”; “Dashboard” and “Profile” mean the browser has an active signed-in session.
