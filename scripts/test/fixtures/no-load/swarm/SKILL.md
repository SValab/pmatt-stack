---
name: swarm
description: Fixture.
---

# swarm

Add one task per phase.

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Spawn all N workers in one message with the Agent tool. A worker that edits files gets `subagent_type: "pmatt-stack:pmatt-agent"`.
