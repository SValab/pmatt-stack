---
name: pmatt-help
description: Ask which pmatt-stack skill, flow, or playbook fits your situation, and get a prompt to send. It recommends and never starts the work.
disable-model-invocation: true
---

# pmatt help

Answer the user's question about pmatt-stack, hand them a prompt they can send, and name the file the answer came from. Never start the work. The user asked which way to go, and a run spends real tokens, so let them send the prompt.

A message that asks for work, such as "use pmatt-stack to fix this bug", is still not yours to do. Give them the prompt to send with `/pmatt-stack:pmatt-mode` in front, and stop.

## Rules

- **Open the skill before you describe it.** Before you say what a skill does, or recommend skipping a step, read that skill's SKILL.md. The flow map and close calls below are for orientation only. When a SKILL.md disagrees with this file, trust the SKILL.md.
- **User-invoked skills are installed.** A skill with `disable-model-invocation: true` is missing from your skill list and refuses the Skill tool. It is still installed. Never tell the user it is absent. Tell them to type `/pmatt-stack:<name>`.
- **Read the skill list from disk, every time.** Run `grep -H -E "^(description|disable-model-invocation):" <base>/../*/SKILL.md`, where `<base>` is this skill's base directory. Each folder is a skill. A skill with `disable-model-invocation: true` is user-invoked. The rest are model-invoked: the agent reaches them on its own, and the user can also type them.

## Find out what they need

Infer the need from the message and the conversation. A named situation, such as "which skill reviews a PR?", goes straight to its section. If the need is still unclear, ask one multiple-choice question with `AskUserQuestion`, then answer only the section they pick:

- Get set up
- Start a task with `pmatt-mode`
- Pick a skill or a flow
- Fix a run that went wrong
- Make pmatt-stack my own

Check the state that changes the answer, and mention it only when it does:

- No `docs/agents/issue-tracker.md` in the repo means `/pmatt-stack:setup-pmatt-stack` has not run here, so the planning chain has no tracker. Mention it when the question touches `wayfinder`, `to-spec`, `to-tickets`, `triage`, or the `implement` skills.
- No `verify-*` skill in `.claude/skills/` means agents have no scripted way to drive the app. Mention `create-verification-skill` when the question is about proving a change works.
- No formal verification skill means no property is checked past what tests reach. Mention `/pmatt-stack:create-formal-verification-skill` when the question is about a race, an invariant, or another case tests rarely hit. When one exists and the code it covers changed after the commit it records as last in sync, mention `/pmatt-stack:maintain-formal-verification-skill`.

## Get set up

1. Run `/pmatt-stack:setup-pmatt-stack` once per repo. It picks the issue tracker (local `.scratch/` files, GitHub, or GitLab), the triage labels, and the domain doc layout, and writes them to `docs/agents/`. It then offers to generate a verification skill for the project.
2. Start a real task with `/pmatt-stack:pmatt-mode`, a goal, and a check that can pass or fail.

Models per role live in the `pmatt-mode` skill folder, in `references/models.md`. The user edits that file directly to change a role's model or effort. Every skill reads it from beside its own folder, so the edit works in any repo. In an installed plugin, the file sits in Claude Code's plugin cache, and a plugin update replaces it, so keep a changed table in a fork of pmatt-stack. If cost is the worry, say where the tokens go: subagents and review panels. Lower the effort on the busy roles, shorten a panel list, and save `pmatt-mode` for work that needs rigor.

## Start a task with `pmatt-mode`

`/pmatt-stack:pmatt-mode` matches the task to a playbook, copies the playbook's steps into the session's task list, and runs the other skills as the steps need them. A step it skips stays in the list as `skip: <reason>`. A good prompt states the goal and how to tell it's done. It doesn't list skills, because a hand-written sequence tends to drop or reorder steps the playbook would keep. Read [references/prompting.md](references/prompting.md) before you help the user word a prompt.

`pmatt-mode` loads into this session's context. Mid-chat, "new task" makes it match a fresh playbook. After `/clear`, or when the style fades after `/compact`, run it again.

## The flow map

Most build work follows one main flow. Read each skill's SKILL.md before you recommend it.

1. **Sharpen the idea.** `defining-problems` defines the problem when a request names a solution, or when nobody can say what the request fixes. `idea-refine` widens a raw idea. `/pmatt-stack:grill-with-docs` interviews the user in a working directory and records `GLOSSARY.md` terms and ADRs. `/pmatt-stack:grill-me` runs the same interview with nothing saved.
2. **Detour to a prototype** when a question needs a runnable answer. `prototype` builds the throwaway program. `/pmatt-stack:handoff` carries the context out and back when the prototype lives in another directory.
3. **Is it a multi-session build?**
   - No: `/pmatt-stack:pmatt-mode` runs the Feature playbook in this session.
   - Yes, and the decisions are still open: `/pmatt-stack:wayfinder` charts decision tickets and resolves one per session, then hands off to `to-spec`.
   - Yes, and the decisions are made: `/pmatt-stack:to-spec`, then `/pmatt-stack:to-tickets`, in one context window. Then build the tickets with `/pmatt-stack:implement` per ticket (with `/clear` between), `/pmatt-stack:implement-tickets-sequentially` for a `.scratch/` folder run in order, or `/pmatt-stack:implement-spec` for the whole spec in parallel on one integration branch.
   - Code gets built by `tdd`, reviewed by `code-review`, and its PR body written by `pr`.
4. **Look back.** `/pmatt-stack:retro` looks back over the session and proposes changes to the agent's environment, not the code.

Other ways into the main flow:

- Issues and requests that someone else filed → `/pmatt-stack:triage`.
- Something broken → `diagnosing-bugs`, or the Bug fix playbook through `pmatt-mode`.
- Codebase upkeep → `/pmatt-stack:improve-codebase-architecture`, which feeds an idea into `grill-with-docs`.

At each phase boundary, the user picks Continue, `/clear`, `/pmatt-stack:handoff`, a subagent, or `/compact`, in that order of preference. [references/phase-boundaries.md](references/phase-boundaries.md) holds the decision tree.

## Pick a skill

The default answer is `/pmatt-stack:pmatt-mode`, which runs most model-invoked skills when its steps need them. Name a skill directly when the user wants more or less of something than a playbook gives. Build the list from disk per the Rules, read the skill before you recommend it, and give one example prompt.

Close calls:

- **Understanding.** `how` explains what the code does now. `why` explains the reasons it is shaped that way. `explain` runs one or both and explains the result plainly in one pass. `feature-map` answers what the product does for a user or a role, from an evidence-backed map that stakeholders read. It is installed in the repo apart from this plugin. `/pmatt-stack:teach` runs a course over several sessions. `research` reads primary sources outside the repo and writes a cited file. `/pmatt-stack:wait-what` re-explains the last reply when the user did not follow it.
- **Catching up.** `/pmatt-stack:recall` rebuilds context across recent sessions. `ketchup` covers only this session since the user's last message. `show-me-your-work` reads back the decision trail of an unattended run. The Session pickup playbook resumes one specific session or branch. `/pmatt-stack:handoff` writes `.scratch/handoff.md` for another session to pick up.
- **Interviewing and framing.** `grilling` is the base interview skill. `grill-me` and `grill-with-docs` are its two wrappers. `defining-problems` grills the user about the problem alone, before any solution, and ends in a problem statement with evidence. `idea-refine` diverges before any of them narrows. `/pmatt-stack:sharpen` rewrites a prompt to make the task deeper, not bigger, before it is sent. `/pmatt-stack:to-questionnaire` aims the questions at someone else.
- **Design.** `prototype` settles a question by running something. `architect` sketches types and module shape before code, then implements. `codebase-design` is the deep-module vocabulary both use. `domain-modeling` owns the glossary and ADRs. `improve-codebase-architecture` surveys the codebase for deepening opportunities.
- **Parallel work.** `arena` gives every runner one brief under a different constraint and grafts the best into one result. `swarm` splits work into slices or a race and returns one report.
- **Review.** `code-review` reviews the diff since a fixed point against standards and spec. `interrogate` tries to break a change and keeps only findings a run proves. `blast-radius` looks for breakage outside the diff. `no-comments` strips comments with a reviewer that didn't write them.
- **Bugs and tests.** `diagnosing-bugs` drives a hard bug from a red feedback loop to a fix. `tdd` builds behavior test-first. `benchmark-checklist` vets a perf number before anyone acts on it.
- **Big runs.** `figure-it-out` designs one rigorous run for a large change. The Autonomous run playbook drives one task to a finish condition. `wayfinder` plans across sessions. `implement-spec` builds a planned spec in parallel.
- **Proof.** `create-verification-skill` writes the project's `verify-<app>` skill and its harness, and seeds the feature map. `maintain-verification-skill` keeps the `verify-<app>` skill and the feature map in line with the app. `/pmatt-stack:create-formal-verification-skill` proves a property in every case in scope, and `/pmatt-stack:maintain-formal-verification-skill` keeps it in sync. `statechart` model-checks how a system moves between states and draws it as a statechart.
- **Learning.** `/pmatt-stack:retro` proposes environment changes after a session. `/pmatt-stack:correct` turns a repeated mistake into a check that fails. `/pmatt-stack:automate-me` drafts a personal mode skill from the user's own habits.
- **Writing.** `writing-files` is the user's global standard for any file people read. `writing-for-agents` covers skills and agent docs. `skill-descriptions` covers a skill's description line. `pr` writes a PR body. `typescript-best-practices` applies to `.ts` and `.tsx` work. `principles` holds the twenty rules `pmatt-mode` cites.
- **Help and setup.** `/pmatt-stack:pmatt-help` is this skill. `/pmatt-stack:setup-pmatt-stack` configures a repo.

When a folder on disk appears in no close call, route by its description.

## Playbooks and principles

Playbooks are step lists inside `pmatt-mode`, not skills, so they have no slash command. Inside `/pmatt-stack:pmatt-mode`, describing the task picks one, and these phrases name one directly:

- "babysit this PR" or "check on PR 123" runs Babysit. It drives the PR to merge-ready and stops. It never merges unless the user asks to merge, land, or ship.
- "land the stack" runs Shipping.
- "take over this branch" runs Session pickup.
- "pause safely" runs Pause safely.
- "full autopilot on this queue" runs Autopilot-full. "Autopilot, don't merge" runs Autopilot-stack.
- "run the eval playbook" runs Eval.

The Playbooks section of the `pmatt-mode` SKILL.md lists all twenty and when each applies.

Principles are twenty short rules in the `principles` skill. Every run that loads `pmatt-rules` reads the principles that apply and names each one that changed a decision. The user steers with the names, as in "apply prove-it-works, show me the real output".

## Fix a run that went wrong

| Symptom | Fix |
|---|---|
| The style stopped applying | Run `/pmatt-stack:pmatt-mode` again, or start the message with "new task". |
| A question got treated as the next step of the last task | Say "new task", or say the turn doesn't need the mode. |
| The agent said a skill is not installed | It is user-invoked, so it is missing from the agent's list. Type `/pmatt-stack:<name>`. |
| Runs cost more than expected | Lower the effort on the busy roles in `references/models.md`. |
| Parallel agents overwrote each other | Give each agent `isolation: "worktree"` and name the branch it checks out. |
| A worktree's tests skipped and reported green | Worktrees lack gitignored fixtures. Treat a skipped test as unverified. |
| An unattended run moved but finished nothing | It needs a check that can pass or fail, not a duration. |
| The reply claims success from a green build | Ask for the real command, flow, stored value, or profile. That is the `prove-it-works` principle. |

For a run that drifts, [references/prompting.md](references/prompting.md) has one-line steers.

## Make pmatt-stack my own

- `/pmatt-stack:automate-me` drafts a personal mode skill from the user's own history, to use beside `pmatt-mode`.
- `/pmatt-stack:retro` after a session proposes environment changes the user approves.
- `/pmatt-stack:pmatt-mode write a skill for <workflow>` runs the authoring playbook. The Eval playbook tests a skill change blind.
- Fix a misbehaving skill in its own PR, not inside the feature work where it went wrong.

## Reply

Lead with the answer. Give at most one example prompt in a code block, adapted from [references/recipes.md](references/recipes.md) when one fits. Name the SKILL.md you read. Keep it short unless the user asked for the whole map.
