---
name: how
description: "Explains how part of this codebase works, from a subagent that reads the code. Use when the user asks how X works, wants a walkthrough before changing something, or asks which module or layer some code belongs in. For why the code is shaped that way, use the why skill."
---

# How

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Explore the codebase to answer "how does X work?" questions. When a source outside this repo answers the question, such as a library's docs, an API, a spec, or a paper, call the Skill tool with `pmatt-stack:research` instead.

If the scope is ambiguous, state your interpretation and explore. The user can redirect.

## 1. Map first

When the repo has a `.feature-map/`, call the Skill tool with `feature-map` and run `fmap find` with the question's words. Give the subagent the matching record ids, and the source paths those records' evidence cites, as starting points. If the question asks what the product does for a user or a role, rather than how the code does it, use the `feature-map` skill's Investigate mode instead.

## 2. Explain

Spawn one subagent to explore and explain in one pass. Use the Agent tool with `subagent_type: "Explore"`, `model: "opus"`, and `effort: "xhigh"`. Give the subagent the user's question and this brief:

> Explore the codebase and write an architectural explanation for a senior engineer unfamiliar with this area. After reading it, they should have a solid mental model of the architecture and be able to start working in it confidently. Do not edit files.

## 3. Present

Present the subagent's output. Light edits for clarity or context from the conversation are fine. Do not substantially rewrite it.

When the user asks to keep the findings, write the explanation to a single Markdown file, the way the `research` skill does. Cite each claim's `file:line`. Save the file where the repo already keeps such notes. If the repo has no such place, save it in `.scratch/` and tell the user the path.
