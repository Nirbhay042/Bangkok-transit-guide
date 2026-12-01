---
name: Hotel price estimates
description: Attribution and display rules for public estimates when Agoda snapshot prices are missing.
---

For missing Agoda prices, show a public estimate only when a source gives a verifiable rate for the exact hotel. Keep estimates separate from Agoda snapshot fields. Show the original source amount and currency, the source link, and the date or date basis; if converted to INR, disclose the exchange rate and its date. Clearly label the value as an estimate, not a live or selected-date quote. If no reliable exact-property rate is available, leave it unavailable rather than substituting a nearby hotel or guessing.

For Plan my Trip hotel research, try direct Google Gemini Search first, then use the curated Bangkok guide hotel list if live search fails. If neither source yields options, report unavailable. Do not show a date- or guest-specific rate unless it is independently verified against the source.

**Why:** the user approved labeled estimates from free public sources and specified the live-search-to-guide fallback for trip planning; hotel rates still vary by dates, room, fees, and availability.

**How to apply:** use estimates only when the snapshot has no usable price; never overwrite an existing snapshot. Preserve source/date context in the card and details view. For trips, use Google-grounded source links or curated guide records, never model-generated prices as verified evidence.
