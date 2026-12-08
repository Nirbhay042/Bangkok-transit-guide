---
name: Offline download behavior
description: Product rules for the Bangkok Transit Guide download prompt and offline content pack.
---

**Rule:** Show a guest-accessible “Download as app” action in the floating prompt and header while no installation is detected; one tap triggers the browser's PWA install prompt and starts the full offline pack. Show “Downloading” with byte-based percentage during transfer, “Downloaded” only when every asset is cached, and hide the navbar download control after installation or full completion. Preserve “Open in app” for devices where a PWA installation already exists.

**Rule:** A user tap downloads every bundled, same-origin static app asset, including bundled photos and videos. Do not cache live API or account data; Metro route and fare calculations remain online-only. Detect installed web apps/native related apps only where the browser exposes that information; do not persist an install flag because the user can uninstall later.

**Rule:** When the app is running in confirmed installed mode, hide the download/open prompt. In browser mode, show “Open in app” only after installation is detected; cached offline files alone are not proof of installation.

**Why:** The user wants one action to install the app and save the full offline pack. The PWA launcher shell (about 45 KB) and cached website assets (about 29 MB) remain separate browser storage entries; neither size should be misrepresented as the other.

**How to apply:** Keep the combined action guest-accessible and user-initiated in browser mode. Capture `beforeinstallprompt`, then call it synchronously from the download button's click flow while also starting the offline-pack worker. Continue the pack even if the user dismisses installation. Retain related-app detection for existing installs; a site cannot uninstall an existing PWA or make its launcher size include Cache Storage. Installed-app detection/launch is browser-dependent; iOS Safari cannot generally report whether the same-origin PWA was added to the Home Screen. Hide controls while running as an installed app; do not persist installed state or cache private/live data.
