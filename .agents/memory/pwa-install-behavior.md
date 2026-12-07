---
name: Offline download behavior
description: Product rules for the Bangkok Transit Guide download prompt and offline content pack.
---

**Rule:** Show a guest-accessible “Download as app” action in the floating prompt and header while no installation is detected; both controls trigger the same offline pack and browser install flow. Keep byte-based percentage progress, but do not show offline-pack descriptions or size text beneath the idle button. Once installation is detected, hide the header download control and show “Open in app” in the floating prompt.

**Rule:** A user tap downloads every bundled, same-origin static app asset, including bundled photos and videos. Do not cache live API or account data; Metro route and fare calculations remain online-only. Detect installed web apps/native related apps only where the browser exposes that information; do not persist an install flag because the user can uninstall later.

**Rule:** When the app is running in confirmed installed mode, hide the download/open prompt. In browser mode, show “Open in app” only after installation is detected; cached offline files alone are not proof of installation.

**Why:** The user wants one simple download path, a clear reopen action on devices where installation is confirmed, and no misleading installed state based only on cached files.

**How to apply:** Keep the action guest-accessible and user-initiated in browser mode. Use `beforeinstallprompt` and related-app detection where available, give platform install steps where it is not, and never claim installed state from cache completion. Installed-app detection/launch is browser-dependent; iOS Safari cannot generally report whether the same-origin PWA was added to the Home Screen. Hide controls while running as an installed app; do not persist installed state or cache private/live data.
