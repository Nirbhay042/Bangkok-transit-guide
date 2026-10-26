---
name: Official Bangkok rail station data
description: Verified operator route-list coverage and count handling for Bangkok transit diagrams.
---

The EBM route-map station-list endpoint (`https://www.ebm.co.th/mobapi-routemap/api/RouteMap/StationList?lang=en`, POST) returns English station names, codes, coordinates, and route membership for Sukhumvit, Silom, Gold, Yellow, and Pink lines. Pink includes PK01–PK30 plus the MT01–MT02 branch from PK10. BEM’s official Blue/Purple line pages publish station names and codes; SRT’s official Red Line page and Thailand’s official site publish Red Line and Airport Rail Link station sequences.

As checked on 2026-10-27, operator counts differ from the older user-supplied map reference: Sukhumvit 47 rather than 46, Blue 38 rather than 39, and Pink 30 main-route stations plus two branch stops rather than 30 total.

**Why:** The user chose a complete map rebuilt from official operator data, and stale counts or omitted branch stops would make it misleading.

**How to apply:** Use current operator station sequences when updating rail maps and call out count differences instead of silently carrying forward older totals. If official coordinates are unavailable, mark the diagram as schematic and not to scale.
