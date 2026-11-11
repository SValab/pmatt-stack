---
name: research
description: Investigate a question against high-trust primary sources and capture the findings as a Markdown file in the repo. Use when the user wants a topic researched, docs or API facts gathered, or reading legwork delegated to a background agent.
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Spin up a **background agent** to do the research, so you keep working while it reads. Spawn it with the Agent tool's default type and a fresh context window. The background agent does the reading itself and never spawns another research agent. Say so in its brief. Its brief also says to call the Skill tool with `pmatt-stack:pmatt-rules` first, because people read the file it writes.

Its job:

1. Investigate the question against **primary sources** (official docs, source code, specs, first-party APIs), not a secondary write-up of them. Follow every claim back to the source that owns it.
2. Write the findings to a single Markdown file, citing each claim's source. Put each claim in one confidence tier, and phrase it to match:
   - **Direct**: a primary source states it. Say it plainly and cite the source.
   - **Supported**: no source states it, but several converge on it. Cite each one.
   - **Inferred**: a reasonable reading that no source states. Hedge it and show the chain of reasoning.
   - **Speculative**: plausible on thin evidence, where other readings fit as well. Mark it as a guess.
   - **Unknown**: you looked and could not find out. Name the sources you searched and the terms you searched for.
3. Save it where the repo already keeps such notes; match the existing convention, and if there is none, put it somewhere sensible and say where.
