---
name: Public vs signed-in guide content
description: The Bangkok guide’s access rule for the homepage and destination details.
---

**Rule:** Public visitors should see the homepage feature names and a generic visual preview only. Hotel, food, metro, street, popular-place, map, trip, community, photo, profile, and shared-trip features belong behind Clerk sign-in. Clicking a traveler feature should offer both sign-in and sign-up, then return the user to that feature after authentication.

**Why:** The user repeatedly clarified that guest visitors should see only features and that actual Bangkok details should appear after sign-in, and later specified that selecting a feature should lead to sign-in or sign-up before opening it.

**How to apply:** Keep the homepage and feature directory public, but protect traveler feature routes from both clicks and direct URLs, including shared-trip links. Carry a safe internal destination through Clerk sign-in/sign-up and open it after authentication. When checking the guest view, confirm the navbar shows “Sign in” and “Sign up”; “Dashboard” and “Profile” mean the browser has an active signed-in session.
