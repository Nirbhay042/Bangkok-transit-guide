---
name: Offline download behavior
description: Product rules for the Bangkok Transit Guide download prompt and offline content pack.
---

**Rule:** Show a guest-accessible “Download as app” action in the floating prompt and header while no installation is detected; both controls trigger the full offline pack only, never the browser install prompt. Show “Downloading” during transfer, “Downloaded” only when every asset is cached, and hide the navbar download control after full completion. Keep byte-based percentage progress, but do not show offline-pack descriptions or size text beneath the idle button. Preserve “Open in app” for devices where a PWA installation already exists.

**Rule:** A user tap downloads every bundled, same-origin static app asset, including bundled photos and videos. Do not cache live API or account data; Metro route and fare calculations remain online-only. Detect installed web apps/native related apps only where the browser exposes that information; do not persist an install flag because the user can uninstall later.

**Rule:** When the app is running in confirmed installed mode, hide the download/open prompt. In browser mode, show “Open in app” only after installation is detected; cached offline files alone are not proof of installation.

**Why:** The user wants the full offline pack, not a small Chrome-installed PWA shell; cached website files and the browser's app-install size are separate. Keep the reopen action for an installation that already exists and do not infer installation from cache completion.

**How to apply:** Keep the offline-pack action guest-accessible and user-initiated in browser mode. Suppress `beforeinstallprompt` without calling it; retain related-app detection for existing installs. A site cannot uninstall an existing PWA or make its launcher size include Cache Storage. Installed-app detection/launch is browser-dependent; iOS Safari cannot generally report whether the same-origin PWA was added to the Home Screen. Hide controls while running as an installed app; do not persist installed state or cache private/live data.
