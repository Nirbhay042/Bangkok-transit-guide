---
name: Official metro timetable policy
description: The user's accuracy requirements for Bangkok rail schedules.
---

Use operator-published timetable data only. Do not estimate or invent exact arrival times for a selected station-to-station trip; show them as unavailable when the official source does not publish them. Distinguish scheduled service information from live arrival tracking, and make the operator source and schedule date visible.

For selected Metro station pairs, the user separately approved Google Maps transit estimates for total distance and journey duration. Label these as estimates; they may include walking, waiting, and transfers and are not live train departures or official schedules. Fare remains based on the user's supplied formulas.

For SRT national-rail data, show only timings for stations in Bangkok on the Bangkok guide; do not list the other province stops.

When a requested timing is unavailable in the official data, tell the user which service, station, date, or time is missing. The user will check the official source and provide the missing information.

When the user sends schedule data they checked on an operator site, add those values exactly as provided. Preserve the operator, route/station, service date or day type, and source URL when supplied; do not infer missing times or present user-provided entries as independently verified.

As verified on 2026-10-21, SRTET's Red Line page exposes dated departure tables but not train numbers or exact arrival times. The SRT long-distance timetable requires the operator's browser verification, and no public official Airport Rail Link station-to-station feed was verified. Recheck these sources before expanding in-app rail coverage.

**Why:** The user wants official departure/arrival information only, while explicitly choosing Google Maps for estimated total journey distance and duration.

**How to apply:** Keep train departure/arrival times tied to official schedules or mark them unavailable. Use attributed Google Maps estimates only for total trip distance and duration, and preserve the user-provided fare formulas.
