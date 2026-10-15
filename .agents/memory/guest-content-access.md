---
name: Public vs signed-in guide content
description: The Bangkok guide’s access rule for the homepage and destination details.
---

**Rule:** Public visitors should see the homepage feature names and a generic visual preview only. Hotel, food, metro, street, popular-place, map, and other detailed guide content belongs behind Clerk sign-in.

**Why:** The user repeatedly clarified that guest visitors should see only features and that actual Bangkok details should appear after sign-in.

**How to apply:** Use Clerk auth state to select the public or traveler homepage. When checking the guest view, confirm the navbar shows “Sign in” and “Sign up”; “Dashboard” and “Profile” mean the browser has an active signed-in session.
