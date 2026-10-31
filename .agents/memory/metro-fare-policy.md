---
name: Metro fare policy
description: Fare accuracy and coverage rules for the Bangkok route planner.
---

Use fare values supplied by the user for an exact route option, or operator-published adult one-way tariffs for other selected journeys. For BTS Sukhumvit and Silom journeys, use the user's zero-based hop formula; keep the maximum at ฿62 for a single line and use ฿68 when both lines are used. For MRT Blue and Purple journeys, use the user's formula `17 + floor((hops - 1) * 2.45)`, with a ฿45 single-line cap and ฿71 cap when both lines are used; the formula returns ฿17 for zero or one hop. These user-supplied formulas are not independently verified as official tariffs. Do not calculate a total from guessed rates, map distance, or an unverified fare matrix. If any route leg lacks a supplied or verified fare, show the total as unavailable and identify the affected line or lines. Only sum separate fare legs when the ticket treatment is clear.

**Why:** The user selected adult one-way fares and provided explicit fares for a primary and alternate route; the guide must not present guessed prices as supplied or official.

**How to apply:** Prefer an exact user-supplied route fare when available. Apply BTS and MRT formulas to map station-to-station hops without adding the origin station. A single-hop Kheha–Sai Luat ride is ฿17; BTS trips using both lines cap at ฿68; MRT Blue/Purple trips cap at ฿45 on one line or ฿71 across both. Otherwise, keep fare tables and effective dates tied to operator sources, refresh them when rates change, and add new lines only after verifying their official fare source.
