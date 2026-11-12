---
name: how
description: "Explains how part of this codebase works, from subagents that read the code. Use when the user asks how X works, wants a walkthrough before changing something, or asks which module or layer some code belongs in. For why the code is shaped that way, use the why skill."
---

# How

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Explore the codebase to answer "how does X work?" questions. Produce architectural explanations at the level of a senior engineer onboarding onto a subsystem, enough to build a working mental model, not so much that it reads like annotated source code.

This skill reads this repo's code. When a source outside this repo answers the question, such as a library's docs, an API, a spec, or a paper, call the Skill tool with `pmatt-stack:research` instead.

Spawn every agent with the Agent tool and `subagent_type: "Explore"`, and write "do not edit files" in each brief. After the agents return, check `git status`. Run explorers on `model: "sonnet"` at `effort: "high"`, or at `medium` for a narrow, mechanical slice. Run explainers on `model: "opus"` at `effort: "high"`, or at `xhigh` for a cross-cutting subsystem.

## Map first

When the repo has a `.feature-map/`, call the Skill tool with `feature-map` before you explore. Then run `fmap find` with the question's words. As starting points, give each agent the matching record ids and the source paths that those records' evidence cites. If the question asks what the product does for a user or a role, rather than how the code does it, use the `feature-map` skill's Investigate mode instead.

## 1. Assess complexity

If the scope is ambiguous, state your interpretation and explore. The user can redirect.

- **Simple** (a single module, a small utility, a narrow question such as "how does function X work"): no explorers. Spawn one explainer that explores and explains in one pass, built from `references/explainer-prompt.md` without the explorer-findings section. Go to step 4.
- **Complex** (a subsystem spanning multiple files or services, a cross-cutting feature, a full architectural overview): go to step 2.

When in doubt, take the simple path.

## 2. Explore (complex only)

Decompose the question into 2 to 4 angles, each a distinct slice of the subsystem. Spawn all explorers in a single message, each with `references/explorer-prompt.md` and its angle filled in.

## 3. Synthesize (complex only)

Once all explorers have returned, spawn one explainer with `references/explainer-prompt.md` and every explorer's findings filled in.

## 4. Present

Present the explainer's output. Light edits for clarity or context from the conversation are fine. Do not substantially rewrite it.

When the user asks to keep the findings, write the explanation to a single Markdown file, the way the `research` skill does. Cite each claim's `file:line`. Save the file where the repo already keeps such notes. If the repo has no such place, save it in `.scratch/` and tell the user the path.

## Output format

The explanation uses the sections defined in `references/explainer-prompt.md`, dropping any that do not apply: Overview, Key Concepts, How It Works, Where Things Live, Gotchas.
