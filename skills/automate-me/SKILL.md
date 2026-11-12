---
name: automate-me
description: "Draft or refresh your personal <handle>-mode skill from your working conventions and recent sessions in this workspace."
disable-model-invocation: true
---

# Automate me

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

A guided flow for turning the user's working conventions into a skill agents will follow. The output is one `-mode` skill tailored to them (e.g. `jay-mode`, `priya-mode`).

This skill runs its own mining pass in step 1, then calls three skills: `writing-for-agents` and `skill-descriptions` to author the mode skill, and the user's `writing-files` skill to check its prose. This skill sets the order, and each skill's rules stay in that skill.

## Flow

### 0. Check for an existing skill

Search three places for a mode skill whose name matches the user's handle: `.claude/skills/**/*-mode/SKILL.md` in the project, `~/.claude/skills/*-mode/SKILL.md`, and `skills/*-mode/SKILL.md` in this plugin. The project search is recursive because a mode skill can sit in a personal category directory such as `.claude/skills/<handle>/`. Skip `pmatt-mode`, which is this plugin's router and not a personal mode. If one exists, confirm intent with `AskUserQuestion` (unless they already said "update my skill" or similar):

- Update the existing skill (default for repeat runs)
- Start fresh (rare, ask why before doing it)

Update mode changes the rest of the flow:
- Step 1 mines only history since the skill was last edited (`git log -1 --format=%cI <path>`).
- Step 2 asks what's changed or missing, not what to capture from zero.
- Step 4 edits the existing file in place. Preserve sections the user hasn't contradicted. Revise ones with new evidence. Add new sections only for genuinely new rules.

### 1. Mine their history

Before you start the mining subagents, find the active workspace's transcripts. They live at `~/.claude/projects/<slug>/*.jsonl`, one file per session. The `<slug>` is the workspace path with every character other than a letter, digit, or hyphen turned into "-", so `C:\Development\my_app` becomes `C--Development-my-app`. Read only that folder. A glob across `~/.claude/projects/*/` would read private chats from unrelated projects.

Survey recent agent conversations within that scope for recurring patterns. Run multiple parallel subagents across slices of history (e.g. last 2-4 weeks, split into 3 slices so each has enough material). Start each one with an Agent tool call that sets `subagent_type: "Explore"`, `model: "sonnet"`, and `effort: "medium"`, and put "do not edit files" in its brief. Each slice mining subagent reads transcripts from the workspace-scoped path the parent provides, looks for the signals below, and returns a short structured list of patterns it saw with evidence pointers. Default signals worth hunting:

- Response preferences (length, tone, format, "dumb it down" corrections)
- Delegation habits (subagents, models, specialized workflows, parallelism)
- Verification posture (what "done" means, unit tests vs live repro, reviewers)
- Code and prose discipline (style, principles cited, lint/format tools)
- Process conventions (worktrees, commits, PRs, review/merge tooling)
- Meta preferences (fixing skills mid-task, proposing new ones)

Cross-check across slices before elevating a signal. Patterns seen in 2+ slices are high-confidence. Lone signals are weak and usually get dropped.

### 2. Ask the user directly

Mining misses intent that hasn't come up yet. Use the `AskUserQuestion` tool (structured multi-choice) rather than asking the user to type from scratch.

Ask one or two questions per round, each with up to 4 options, and set `multiSelect: true` on category questions. Start broad ("Which areas matter most?"), then follow up with specific options on the areas the user picks. After the structured rounds, ask one free-form question in chat to catch anything the options missed.

Don't dump 20 questions.

### 3. Cluster findings

Group the combined signals into sections. Common ones (use only what applies):

- **Response style**: length, tone, format.
- **Autonomy**: how much to do without asking, MCP tool use.
- **Understand first**: which skills to reach for when scoping or investigating a change.
- **Subagents**: default, parallelism, model-to-task, specialized workflows.
- **Prose / code discipline**: principles, lint tools, style guides.
- **Review and verify**: repro posture, verification skills, live-testing tools.
- **Process**: git worktrees, commits, PRs, review/merge tooling.
- **Skills**: skill-authoring habits, fix-the-skill-first, proposing new skills.

To see how much detail a section holds, read `../pmatt-rules/SKILL.md` and `../pmatt-mode/SKILL.md` from this skill's base directory. Copy their level of detail and leave their rules behind, because the user's rules differ from theirs. `references/mode-template.md` maps these sections onto the sections of those two files.

### 4. Draft the skill

Call the `writing-for-agents` skill with the Skill tool, then write the skill from `references/mode-template.md`. Set these parts:

- **Path:** keep an existing mode skill where it is. For a new mode, write `.claude/skills/<handle>/<handle>-mode/SKILL.md` if the project already has a `.claude/skills/<handle>/` category directory, and `.claude/skills/<handle>-mode/SKILL.md` otherwise. If the user wants the mode in this plugin, write `skills/<handle>-mode/SKILL.md` in the plugin repo and add its row to `docs/catalog.md` and `CREDITS.md`. Then run `node scripts/check-skills.mjs skills/<handle>-mode`.
- **Handle:** the user's first name or chosen identifier.
- **Frontmatter `description`:** call the `skill-descriptions` skill and follow it. A user-invoked mode gets a one-line summary for the user, with no triggers.
- **Frontmatter formatting:** keep `description` as one YAML scalar. If punctuation or wrapping requires it, quote the value or use `description: >-` with indented continuation lines.
- **Frontmatter `disable-model-invocation`:** set it to `true`. Remove it only if the user asks for their mode to apply on every turn. In that case, `skill-descriptions` asks for "Use when" triggers on their name, `/<handle>-mode`, and "work in their style". Keep generic keywords such as "write code" or "review PR" out of the triggers.

### 5. Iterate on prose

Call the user's `writing-files` skill and the `writing-for-agents` skill with the Skill tool, and apply both to every line of the draft.

Show the draft to the user, take their feedback, and revise. Expect several rounds. Cut every line that is not a rule specific to the user, so the mode skill stays short.

### 6. Land it

Work in a worktree, on a branch off the default branch. Commit, write the PR body with the `pr` skill, and open the PR. Push only the branch, never the default branch.

## Guardrails

- **Don't overfit to one conversation.** A preference stated once and contradicted another time is noise. Require multiple instances before codifying it.
- **Don't be clever.** Restating other skills' contents, inventing metaphors, or writing "poetic" prose for an agent reader is cost without benefit. Keep it operational.
- **Name other skills instead of pasting them.** Refer to each skill the user relies on by its skill name, and paste no excerpts from it. Treat principle docs they keep elsewhere the same way.
- **Keep sections minimal.** Only add a section if the user has a specific, non-default rule there. "Communicate clearly" is not a section. "Short paragraphs. Tables when comparing options. Bullets only when items are genuinely parallel." is.
- **Name conventions generic.** Use "the user" or "the human" in imperatives, not the author's first name.
- **Don't force symmetry.** If a user has no process rules worth writing down, skip the Process section entirely.

## Evaluation

A `-mode` skill has no correct output to test against, so skip a benchmark loop. Ask the user whether the skill reads like them and whether it missed anything. Then land it with step 6.

Run a description-optimization loop only if the skill's trigger accuracy turns out to be a problem in practice.

## When not to use

- User wants a task-specific skill rather than their working conventions. Use `writing-for-agents` and `skill-descriptions` alone, with no mining.
- User wants to capture one narrow workflow (e.g. "how I write commit messages"). That's a regular skill, not a mode skill.
