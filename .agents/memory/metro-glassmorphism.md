---
name: Metro glassmorphism scope
description: User's visual scope and future revert instruction for Metro glass styling.
---

Use glassmorphism only on the Metro page. If the user later asks to return the page to how it looked before, remove the glassmorphism and restore the prior appearance.

**Why:** The user explicitly limited this visual effect to Metro and specified how to undo it later.

**How to apply:** Scope the effect to Metro-only selectors. On an explicit restore request, remove those effects and return Metro to its pre-glass styling.
