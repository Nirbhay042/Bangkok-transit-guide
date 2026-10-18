---
name: Autoplay destination videos
description: YouTube embed playback behavior and a safer fallback for cinematic destination footage.
---

**Rule:** Replit preview can show YouTube's “Sign in to confirm you're not a bot” screen instead of playing a public embedded video. If the user names a specific video, honor that source and requested clip rather than silently swapping in unrelated footage. Test playback and explain limitations before offering a substitute.

**Why:** Both YouTube hosts showed verification in preview; the user then clarified that the hero should use their exact YouTube video for its nature, ocean and boat scenes, not city footage.

**How to apply:** Use the supplied video ID and requested 15-second window with YouTube's embed player; do not download or extract the source file. Verify playback, looping and mobile sizing, then ask the user before changing video providers if verification blocks the embed.
