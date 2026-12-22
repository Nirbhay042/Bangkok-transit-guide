---
name: Metro fare policy
description: Fare accuracy and coverage rules for the Bangkok route planner.
---

Use an exact adult station-pair fare from the maintained operator fare matrix whenever the route is covered. If no verified pair exists, calculate with the existing user-provided line formula and label the result as an estimate. Airport Rail Link's published station-step rule may be treated as verified. Do not present an estimate as an exact fare.

**Why:** The user asked for verified fares where available and formula-based estimates only where no verified fare is available.

**How to apply:** Keep the fare tied to the itinerary shown. Mark estimated values with an approximation sign and an "Estimated fare" label; avoid public copy that names data sources.
