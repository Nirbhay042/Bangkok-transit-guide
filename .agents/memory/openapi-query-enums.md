---
name: Numeric OpenAPI query enums
description: Query-string validation caveat for generated numeric enum schemas.
---

Test numeric enum query parameters using actual URL strings, not only JavaScript numbers. The generated literal enum schema may reject `"30"` even when the contract declares an integer, unlike ordinary generated numeric validators that coerce strings.

**Why:** A browser report passed type checking but returned HTTP 400 because a numeric range enum received its normal URL-encoded string representation.

**How to apply:** Normalize only allowlisted numeric query values before validation, preserve the enum restriction, and cover valid and malformed URL strings with regression tests.
