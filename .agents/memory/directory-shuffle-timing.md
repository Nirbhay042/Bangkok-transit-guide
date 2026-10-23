---
name: Directory shuffle timing
description: The user's expected timing for randomizing guide directory cards.
---

**Rule:** Keep hotel, Eat, metro, street, and popular-place card order stable while navigating between pages or revisiting a route. Change the order only after a full browser refresh.

**Why:** The user clarified that visiting a page again must not reshuffle its cards; only a deliberate page refresh should do so.

**How to apply:** Use one shuffle seed per browser document and preserve it across client-side route changes. On a new document, generate a new seed only when the navigation was a reload; regular navigation and back/forward visits should reuse the existing session seed.
