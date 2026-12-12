---
name: Automatic local price display
description: Product rules for visitor-currency price display across hotels, Premium, and trip estimates.
---

Automatically show hotel prices in the visitor's detected country currency. Do not require a manual currency selector. Mark converted prices as approximate and avoid showing the source-currency amount in the hotel price display.

Premium pricing must show USD and the visitor's local-currency equivalent. Currency conversion is display-only: keep configured payment amounts and the existing checkout path unchanged unless the user explicitly asks to change billing behavior.

**Why:** The user asked for automatic local hotel prices and both USD and local currency for Premium, but did not ask to change what checkout charges.

**How to apply:** Resolve country from the hosting country header, then the browser time zone; never treat language preference alone as location. Default to THB if neither identifies a country. Use a cached public reference-rate feed, disclose estimates, and do not persist country, time zone, or IP for currency lookup.
