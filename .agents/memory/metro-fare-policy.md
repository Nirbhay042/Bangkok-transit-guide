---
name: Metro fare policy
description: Fare accuracy and coverage rules for the Bangkok route planner.
---

Use fare values supplied by the user for an exact route option, or operator-published adult one-way tariffs for other selected journeys. For BTS Sukhumvit and Silom journeys, use the user's zero-based hop formula; keep the maximum at ฿62 for a single line and use ฿68 when both lines are used. This is user-supplied, not independently verified as an official tariff. Do not calculate a total from guessed rates, map distance, or an unverified fare matrix. If any route leg lacks a supplied or verified fare, show the total as unavailable and identify the affected line or lines. Only sum separate fare legs when the ticket treatment is clear.

**Why:** The user selected adult one-way fares and provided explicit fares for a primary and alternate route; the guide must not present guessed prices as supplied or official.

**How to apply:** Prefer an exact user-supplied route fare when available. Apply the supplied BTS formula to the combined Sukhumvit/Silom hop count without adding the origin station; a single-hop Kheha–Sai Luat ride is ฿17, and journeys that use both lines cap at ฿68. Otherwise, keep fare tables and effective dates tied to operator sources, refresh them when rates change, and add new lines only after verifying their official fare source.
