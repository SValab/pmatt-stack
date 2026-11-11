---
name: implement-spec
description: Fixture.
---

You have been provided a spec.

4. Start a fresh **implementer subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`.

5. Give the findings to a fresh **fixer subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`.

   - When the merge conflicts, spawn a **merger subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`.

   **Create the verification skill when the app first starts.** Spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`.
