---
name: Offline download behavior
description: Product rules for the Bangkok Transit Guide download prompt and offline content pack.
---

**Rule:** Show one guest-accessible Download action for the offline pack. The floating prompt and persistent header download icon trigger the same download; the prompt's close button only hides it. Do not show a separate in-site Install app action.

**Rule:** A user tap downloads every bundled, same-origin static app asset, including bundled photos and videos. Do not cache live API or account data; Metro route and fare calculations remain online-only.

**Why:** The user chose one simple Download action instead of separate offline-pack and app-install choices, while keeping live calculations online.

**How to apply:** Keep the download guest-accessible and user-initiated. Keep the banner copy minimal, show progress and concise completion or error states, and never cache private or live data.
