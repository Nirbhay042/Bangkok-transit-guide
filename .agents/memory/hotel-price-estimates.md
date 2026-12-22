---
name: Hotel price estimates
description: Attribution and display rules for public estimates when Agoda snapshot prices are missing.
---

For missing snapshot prices, show a public estimate only when a verifiable rate exists for the exact hotel. Keep estimates separate from snapshot fields and clearly label the value as an estimate, not a live or selected-date quote. Do not show source names, source links, or data-source labels on public traveler pages; retain the source amount, currency, link, and date basis in internal metadata. If no reliable exact-property rate is available, leave it unavailable rather than substituting a nearby hotel or guessing.

For Plan my Trip hotel research, try direct Google Gemini Search first, then use the curated Bangkok guide hotel list if live search fails. If neither source yields options, report unavailable. Do not show a date- or guest-specific rate unless it is independently verified against the source.

**Why:** the user asked that public pages not mention data sources; hotel rates still vary by dates, room, fees, and availability.

**How to apply:** use estimates only when the snapshot has no usable price; never overwrite an existing snapshot. Preserve provenance internally and show only estimate/availability caveats publicly. For trips, use verifiable records, never model-generated prices as verified evidence.
