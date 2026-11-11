---
name: implement-spec
description: Fixture.
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

4. Start a fresh **implementer subagent** for each frontier ticket, with the Agent tool.

5. Give the findings to a fresh **fixer subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`.

   - When the merge conflicts, spawn a **merger subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`.

   **Create the verification skill when the app first starts.** Spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`.
