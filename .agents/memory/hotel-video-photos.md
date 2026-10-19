---
name: Hotel photos from result videos
description: Safe matching rule for hotel thumbnails extracted from scrolling Agoda search recordings.
---

Only use a hotel photo when the hotel name and its image are visibly associated in the same result card. A screen recording can show several cards at once, so matching by order or nearby OCR text can assign the wrong property photo.

**Why:** misattributed hotel photos mislead travelers about the property.

**How to apply:** when extracting thumbnails from the supplied Agoda videos, verify each title-to-image pairing visually; otherwise keep an existing verified guide photo or show the photo placeholder. When reading Tesseract TSV, split each row on literal tabs instead of using CSV quote parsing, since OCR text can contain quote characters.
