---
name: PWA install behavior
description: Product rules for showing and suppressing the Bangkok Transit Guide install prompt.
---

**Rule:** Make the install option available to guests and signed-in visitors. Installation belongs to a device/browser, not an account; hide the prompt when the app is running installed or the browser has recorded a successful install. Keep a manual install-instructions path for browsers without a native prompt, especially iOS.

**Why:** The user wants both the website and an installable app experience, with guests able to install before signing in and existing installers not being asked again.

**How to apply:** Do not gate installation behind authentication or account fields. Use browser install events and standalone display-mode detection; clearly account for platform-specific limits where the browser cannot report an installation.
