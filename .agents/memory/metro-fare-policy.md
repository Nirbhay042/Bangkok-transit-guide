---
name: Metro fare policy
description: Fare accuracy and coverage rules for the Bangkok route planner.
---

For every displayed Metro journey fare, use only the user's supplied line formulas against the selected map route's station-to-station hops. Never use the fare stored in a route spreadsheet or matrix; those files may continue supplying route patterns, distance, and time. For BTS Sukhumvit and Silom journeys, use the user's zero-based hop formula; cap at ฿62 for one line and ฿68 when both lines are used. For MRT Blue and Purple journeys, use `17 + floor((hops - 1) * 2.45)`, cap at ฿45 for one line and ฿71 when both lines are used; return ฿17 for zero or one hop. Apply Pink/Yellow (`15 + (hops - 1) * 2`, cap ฿45), Gold (flat ฿16), Airport Rail Link (`15 + (hops - 1) * 5`, cap ฿45), SRT Dark Red (`12 + (hops - 1) * 3`, cap ฿42), SRT Light Red (`12 + (hops - 1) * 4`, cap ฿35), and BRT (฿15 through three hops, then ฿2 per additional hop, cap ฿30), including each formula's minimum fare. These user-supplied formulas are not independently verified as official tariffs. Sum separately calculated fare products on multi-line journeys. If no connected route or a fare formula for a used line is available, show fare as unavailable; never infer it from distance or spreadsheet fare fields.

**Why:** The user explicitly requires all Metro fares to be calculated from their supplied formulas and not changed to spreadsheet fares.

**How to apply:** On every primary or alternate route selection, calculate fare from the aligned map route's ride edges, count hops without adding the origin station, and sum each fare product separately. A single-hop Kheha–Sai Luat ride is ฿17; BTS trips using both lines cap at ฿68; MRT Blue/Purple trips cap at ฿45 on one line or ฿71 across both. Keep spreadsheet distance/time handling separate from fare calculation.
