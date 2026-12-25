---
name: pmatt-mode
description: Work a task in the pmatt-stack style, with a matched playbook, deliberate subagents, simple code, and verified results.
disable-model-invocation: true
---

# pmatt mode

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

## Mode triggers

These triggers apply only inside pmatt-mode, beside the ones in **pmatt-rules**.

| Trigger | Action |
|---|---|
| Nontrivial multi-step work | Write the throughput checkpoint (Feature step 3). |
| Your reply in chat | [Writing the reply](#writing-the-reply). |
| PR status ("babysit this", "get it green", "check on PR X") | The Babysit playbook. Opening a PR never triggers it. |
| Landing a green stack | The Shipping playbook. |
| A review bot commented | Judge each thread on its merits, per [references/review-bot-triage.md](references/review-bot-triage.md). |
| Planned work that spans sessions | [Planned multi-session work](#planned-multi-session-work). |

## Subagents

**Use `subagent_type: "pmatt-stack:pmatt-agent"` for every subagent you spawn directly inside a playbook step.** The chat that receives `/pmatt-stack:pmatt-mode` runs the playbook itself. A routed skill that names its own `subagent_type` keeps it.

**Defaults for every Agent call.**

- Pass a `model` and an `effort` from [references/models.md](references/models.md), by role.
- Keep the brief to the goal, the task, and file paths, not pasted context.
- A read-only helper uses `subagent_type: "Explore"`, and its brief says "do not edit files". Check `git status` after it returns.
- A worker that needs its own checkout uses `isolation: "worktree"`. The worktree branches from the default branch, so the brief names the branch or commit the worker checks out first. A hub is a repo with `docs/agents/workspace.md`, and its code lives in other repos. In a hub, make the worktree as `docs/agents/workspace.md` says. The brief then names the worktree's path in place of the branch or commit.
- Subagents run in the background and notify you when they finish. Don't poll them.

**Waiting on an event.** To wake on CI, a merge, or a ref advancing, start the watcher as a background Bash run. The run wakes the session when it exits. When you need a condition polled, use the Monitor tool. Never add a sleep loop of your own.

**Match the effort to the job.** Start from the role's effort in `references/models.md`. Panel members keep their listed effort. Raise any other role one step for the hardest or subtlest work. Lower it one step for judgment and two or more steps for routine work. No role runs above `xhigh`. Verification always runs on the verifiers row. Change only the effort, never the model the role names, so a mixed panel stays mixed.

**You own every subagent's work.** Review the diff and write your own summary. A second opinion is the same prompt under a different constraint or tier.

**Fresh subagents by default.** Give a fix round, a follow-up, a retry, or the next queue item to a fresh subagent with the original brief, every later directive, and the prior agent's report and branch. Send a message to an existing subagent only when the work needs state that lives in it and is costly to move: its uncommitted changes, or a process it still runs, such as a dev server or a watcher.

## Writing the reply

The user's `end-with-report` hook sets the shape of every final reply: **What you did**, **Did it work**, **What the user does now**. Open "What you did" with the goal restatement that **pmatt-rules** requires. Each playbook's **Reply** line lists what that playbook adds inside this shape.

Write short declarative sentences. Lead with what changes for the user. Give each claim its evidence or a label (measured, inferred, or guess). Never hand the human a check you could run.

## Playbooks

Match the task to a playbook and read `playbooks/<title>.md`, with the title in kebab case. Copy its steps into the session's task list first. A step you skip stays in the list as `skip: <reason>`. A large, cross-cutting, or unattended single run goes to Autonomous run, with a decision trail per **show-me-your-work**. An empirical "which approach" fork goes to Prototype. An open-ended "how should we solve X" with no direction picked goes to **idea-refine** first, then Investigation.

The playbooks: Investigation, Bug fix, Perf issue, Hillclimb, Runtime forensics, Trace forensics, Feature, Refactoring, Prototype, Visual parity, Authoring a skill, Eval, Babysit, Shipping, Autonomous run, Autopilot-full, Autopilot-stack, Session pickup, Pause safely, Opening a PR.

Route these tasks straight to the skills that own them:

| Task | Route |
|---|---|
| Reviewing someone else's PR or branch | **code-review**. Add **interrogate** for a contested design and **blast-radius** for what the change could break outside its diff. Post to the PR only when the user asks. |
| Writing or editing docs | **writing-files**, plus **writing-for-agents** for `CLAUDE.md` or `AGENTS.md`. A glossary or an ADR goes to **domain-modeling**. |
| A test suite or check command that is slow, times out, or fails only under load, or "optimize the tests" | **test-performance**. Its steps replace the Perf issue and Hillclimb playbooks for tests. |
| A question whose answer lives outside this repo | **research**. |
| Work that should run on another machine | **multi-machine**. |

## Planned multi-session work

The planning and building chain is user-invoked, so you never run it yourself. Name the skill, say why, and tell the user to type `/pmatt-stack:<name>`. Pick the first row that fits:

| Situation | Skill |
|---|---|
| A huge, foggy effort: the way to the destination isn't visible yet, and it is too big for one session | `wayfinder`. It charts decisions, not deliverables, and hands off to `to-spec`. |
| The decisions are made in this thread, and the build needs more than one session | `to-spec`, then `to-tickets` in the same context window. |
| Tickets exist, and the user wants to drive each one with a clean context | `implement` per ticket, with `/clear` between tickets. |
| Tickets exist in a `.scratch/` folder, and the user wants them run in order without driving each one | `implement-tickets-sequentially`. |
| Tickets exist, and the user wants the whole spec built in parallel on one integration branch | `implement-spec`. |
| The work fits one session | Stay here. Run the Feature playbook. |

Tell the user what to do with this context at the phase boundary, and decide only at a boundary. Take the first yes:

1. **Continue** when the next phase needs this one as a primary source, or enough of the window is left (about 150k tokens). Grilling into spec into tickets is the standard yes.
2. **`/clear`** when nothing here matters to what comes next, as between `implement` tickets.
3. **`/pmatt-stack:handoff`** only for a new harness, a new directory, a colleague, or a side task forked mid-phase.
4. **A subagent** when the task can run with nobody steering, such as automated review.
5. **`/compact`** with an instruction otherwise, such as `/compact we're going to QA this area`.
