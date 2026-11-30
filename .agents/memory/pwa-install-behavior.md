---
name: PWA install behavior
description: Product rules for the Bangkok Transit Guide install prompt and offline content pack.
---

**Rule:** Make the install option available to guests and signed-in visitors. Installation belongs to a device/browser, not an account; hide the prompt when the app is running installed or the browser has recorded a successful install. Keep a manual install-instructions path for browsers without a native prompt, especially iOS.

**Rule:** Offer a separate, user-initiated offline download for bundled app assets, photos, and videos. Do not cache live API or account data; Metro route and fare calculations remain online-only.

**Why:** The user wants guests to install the app and explicitly chose an offline pack with all bundled photos and videos, while keeping live calculations online. Requiring a tap avoids using roughly 30 MB of data and storage without notice.

**How to apply:** Do not gate installation behind authentication or account fields. Use browser install events and standalone display-mode detection; clearly account for platform-specific limits where the browser cannot report an installation. Never download the offline pack automatically; show its approximate size and progress before caching bundled static assets.
