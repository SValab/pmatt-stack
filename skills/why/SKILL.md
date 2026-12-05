---
name: why
description: "Investigates why code is shaped the way it is, from the commits, PRs, and other records that introduced it, and returns a cited answer that marks its inferences. Use when the user asks why X works this way or why Y was picked, or asks for design rationale, the cause of a regression, a postmortem, or where a threshold came from. For how the code runs, use how."
---

# Why

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Answer from the record, not the code. Read the commits and PR discussions that introduced the target and each later change. If that trail is thin, read other sources too, such as the ticket, doc, and chat MCP servers this session exposes. Cite what the authors wrote, mark your own inferences as inferences, and say what the record does not answer.
