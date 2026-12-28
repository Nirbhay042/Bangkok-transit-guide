---
name: Offline download behavior
description: Product rules for the Bangkok Transit Guide download prompt and offline content pack.
---

**Rule:** Show a guest-accessible “Download as app” action in the floating prompt and header while no installation is detected. One tap opens the browser's PWA install prompt; only an accepted install starts the full offline pack. Show only the offline pack's byte-based percentage, allow canceling it, and gate standalone app routes until every pack asset is cached. Then show “Open as app” and hide the navbar download control.

**Rule:** A user tap downloads every bundled, same-origin static app asset, including bundled photos and videos. Cache only explicitly marked public guide/transit GET responses as last-synced fallback data; never cache personal, account, admin, payment, or Community data. Keep sign-in, account mutations, payment, and Community actions online-only. Detect installed web apps/native related apps only where the browser exposes that information; do not persist an install flag because the user can uninstall later.

**Rule:** When the app is running in confirmed installed mode, hide the download/open prompt. In browser mode, show “Open in app” only after installation is detected; cached offline files alone are not proof of installation.

**Why:** The user wants install confirmation first, then offline app files and the last-synced public guide/transit data, while private information stays out of browser caches. The PWA launcher shell and cached website assets remain separate browser storage entries.

**How to apply:** Keep the combined action guest-accessible and user-initiated in browser mode. Capture `beforeinstallprompt` and call it synchronously from the download button's click flow; start the offline-pack worker only after the prompt resolves as accepted. Cancellation can stop the cache job but cannot uninstall the already accepted PWA shell, so keep standalone routes gated and let the user resume. Cache a public response only when both the service worker allowlist and the API's explicit public-cache marker approve it; use network-first with stale fallback and a bounded cache. Retain related-app detection for existing installs; a site cannot uninstall a PWA or make its launcher size include Cache Storage. Installed-app detection/launch is browser-dependent; iOS Safari cannot generally report whether the same-origin PWA was added to the Home Screen.

**Rule:** Do not block website routes while an offline pack is incomplete. In installed-app mode, automatically resume an incomplete first offline download without a full-screen gate. Only show “Update app” when a previously completed pack has a newer revision; refresh the check on reconnect and periodically while online. In a normal browser, keep the “Download as app” floating and navbar actions even if an install is detected. During a user-visible transfer, label the action “Downloading” and show byte-based progress.

**Why:** The user reported that online searches were opening into a full-screen offline download gate. They want public routes to remain available, browser install controls to stay consistent, and update prompts restricted to an installed app with a genuinely newer pack.

**How to apply:** Use content-sensitive pack revisions and retain the previous completed-pack marker until the new pack finishes. Resume missing cached assets in the background when the installed app opens; only mark the new revision complete after every asset is saved. OS install verification timing is browser-controlled and cannot be delayed until the cache finishes.
