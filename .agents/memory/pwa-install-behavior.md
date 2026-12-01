---
name: Offline download behavior
description: Product rules for the Bangkok Transit Guide download prompt and offline content pack.
---

**Rule:** Show one guest-accessible Download action that starts the offline pack and invokes native app installation when the browser supports it. The floating prompt and persistent header download icon trigger the same action; the prompt's close button only hides it.

**Rule:** A user tap downloads every bundled, same-origin static app asset, including bundled photos and videos. Do not cache live API or account data; Metro route and fare calculations remain online-only. Report “This app is already downloaded” only when the browser confirms installed mode or the current install event succeeds; do not persist an install flag because the user can uninstall later.

**Rule:** When the app is running in confirmed installed mode, hide the Download button and install prompt.

**Why:** The user chose one button for both offline caching and app installation, while keeping live calculations online and avoiding stale “already installed” claims after uninstall.

**How to apply:** Keep the action guest-accessible and user-initiated in browser mode. Use `beforeinstallprompt` where available, give platform install steps where it is not, and never claim installed state unless the browser can verify it. Hide install controls while running as an installed app; do not persist installed state. Keep the banner copy minimal and never cache private or live data.
