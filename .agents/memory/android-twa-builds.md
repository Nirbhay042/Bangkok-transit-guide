---
name: Android TWA builds
description: Non-obvious Bubblewrap and Android Browser Helper build constraints.
---

For Android Trusted Web Activity builds, verify the resolved Android Browser Helper's minimum SDK requirement instead of trusting the generator default. Bubblewrap's interactive project initialization can fail when standard input is not a real terminal; use a non-interactive project-generation path in that environment.

**Why:** The generated default minSdk was lower than the resolved helper's requirement and caused Android manifest merging to fail. Buffered input also reached the initializer before its prompt was ready.

**How to apply:** Before compiling, align the TWA manifest and Android project with the helper's actual minimum SDK. If the CLI initializer cannot receive interactive input reliably, generate the project programmatically and validate the resulting manifest and signing setup.
