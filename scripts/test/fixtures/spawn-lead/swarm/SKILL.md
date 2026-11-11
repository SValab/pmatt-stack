---
name: swarm
description: Fixture.
---

# swarm

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Spawn all N workers in one message with the Agent tool and `subagent_type: "general-purpose"`.

- A worker that writes code gets `subagent_type: "pmatt-stack:pmatt-agent"`.
