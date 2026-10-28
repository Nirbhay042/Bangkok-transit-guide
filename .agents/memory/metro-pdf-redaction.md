---
name: Transit PDF redactions
description: Preserve the Pink Line route when removing corner panels from the supplied Bangkok transit PDF.
---

Extract the Pink Line geometry and station centers before applying the corner-panel redactions. On this PDF, applying redactions with vector-graphics removal also removes the main Nonthaburi Civic Center–Min Buri route path, even though it does not overlap the panels.

**Why:** The route disappeared from the generated map after panel cleanup, so it must be captured before redaction and drawn back as an SVG overlay.

**How to apply:** When regenerating the transit map, derive the route overlay from the unredacted page, then redact the panels and emit the overlay with the final map assets.
