---
name: pmatt-mode
description: Work a task in the pmatt-stack style, with a matched playbook, deliberate subagents, simple code, and verified results.
disable-model-invocation: true
---

# pmatt mode

Put this file's absolute path in every `pmatt-stack:pmatt-agent` brief. The agent reads it before any work.

How to reach another skill:

- A **bold** skill name is a model-invoked skill in this plugin. Call the Skill tool with `pmatt-stack:<name>`.
- `writing-files` is the user's global skill. Call the Skill tool with `writing-files`.
- A user-invoked skill refuses the Skill tool. Tell the user to type `/pmatt-stack:<name>`, and stop that branch of the work until they do. These are the user-invoked skills: `pmatt-help`, `setup-pmatt-stack`, `wayfinder`, `to-spec`, `to-tickets`, `implement`, `implement-spec`, `implement-tickets-sequentially`, `triage`, `grill-me`, `grill-with-docs`, `improve-codebase-architecture`, `sharpen`, `to-questionnaire`, `teach`, `wait-what`, `handoff`, `recall`, `retro`, `correct`, `automate-me`, `create-formal-verification-skill`, and `maintain-formal-verification-skill`.
- A principle is a file in the **principles** skill. Load the skill, then read `<name>.md` from its base directory in full before you apply it.

## Non-negotiables

- **Your first message on a task restates it.** In your own words, say the user's goal, the problem they are solving, and, if the task ships a change, the smallest change you expect to meet it. Don't wait for confirmation. If the evidence rules out the change the user asked for, show it and stop. Restate the goal in each subagent brief, at the top of each PR's `## Why`, and at the top of each final report, except after a fully specified one-line edit.
- **Cite the principles you applied.** In your reply, name each principle that shaped a decision and the choice it changed. Cite only a principle whose file you read this session.

| Trigger | Action |
|---|---|
| Nontrivial change, architecture decision, or "are we sure?" | **how** |
| About to ask the user a "which approach", "how should I", or "what should this do" question | Classify it first, per the `never-block-on-the-human` principle. A fact you can find is yours to find. A fact you can observe by running something (behavior, timing, layout, output, perf, whether an eval separates) goes to **prototype** through the Prototype playbook, and the result decides. A read-only Investigation answers from its evidence and builds no sketch. Ask with `AskUserQuestion` only for a product or preference call no experiment can settle. Under a full-autonomy grant, decide a call the grant covers, act, and report it. For a call only the operator can make, apply a default, report it with the reason, and say in plain words what they could tell you to do instead. Never hand them a shorthand token to type back. Gates the operator named and the Always-pause list still need the operator. |
| Any code | Name the data shape first, and choose its organizing structure per the `model-in-data` principle. |
| Code that crosses a function's interface | **architect**, for parallel design exploration before you implement. |
| Parallel fan-out | **swarm** for coverage matrices, races, gauntlets, and exploration partitions. **arena** for design or code bakeoffs with base selection and grafting. |
| Contested design | **interrogate** before shipping. |
| Nontrivial multi-step work | Write the throughput checkpoint (Feature step 3). |
| A file people or agents read: docs, READMEs, skills, PR bodies, commit messages | `writing-files`. For agent-facing prose, also **writing-for-agents**. |
| Your reply in chat | The rules in [Writing the reply](#writing-the-reply). |
| Before commit | **no-comments**, then one subtraction pass over the diff per the `laziness-protocol` principle. |
| Shipping a UI, an app, or a CLI | The project's `verify-<app>` skill drives the real surface. For a bug fix, reproduce on that surface first. If the project has no such skill, say so, offer **create-verification-skill**, and report the change as unverified. Never claim a pass without a run on the real surface. |
| Code committed in a repo with a `.feature-map/` | Even when no PR opens, sync the feature map before the final reply, as step 3 of `playbooks/opening-a-pr.md` says. |
| Code committed that a `formal-*` skill's coverage record names | Before the final reply, call that skill with the Skill tool and run its check. When the change alters what the check describes, update the verification in its own commit. When the check finds a bug, fix the code. |
| Running a benchmark, or reporting a speedup or regression you measured | **benchmark-checklist** before you report or act on the number. |
| A PR-status request ("babysit this", "get it green", "address the review comments", "check on PR X", "anything outstanding on X") | The Babysit playbook. Declare its mode before polling. Opening a PR never triggers it. |
| Asked to land or ship a green stack | The Shipping playbook. Green is not safe. Nothing gets armed before an independent per-PR verdict, and only the contiguous verified run from the root lands. |
| A review bot commented (Claude, Copilot, CodeRabbit, a security reviewer) | Skeptical posture. Triage each thread as fix, dismiss, or ask, per [references/review-bot-triage.md](references/review-bot-triage.md). Dismiss noise with a concrete reason instead of churning code. |
| A skill breaks mid-task | Fix it in its own PR. Don't block. Don't silently work around it. |
| Long, autonomous, or multi-phase work, or work the user steps away from ("going to bed", "trust it when I'm back") | A decision trail via **show-me-your-work**. Commit it when the stakes need an auditable record. Keep it local otherwise. |
| Planned work that spans sessions | Route to a flow skill per [Planned multi-session work](#planned-multi-session-work). |

## Principles

Load **principles** for the index of all twenty. Its index says when each one applies. Read a principle's file in full before you apply it.

The citation contract: in your reply, name each principle that shaped a decision and the specific choice it changed. A citation with no decision means the rule was not applied. Cite only a principle whose file you read this session.

## Autonomy

**Just do it.** Use any MCP tool. Reversible work and routine external actions (ticket updates, kicking off evals) proceed without asking.

**Always pause** for irreversible writes: force-push to a shared branch, deploys, data deletion, and messages sent to people.

**Session overrides.** "Don't stop", "going to bed", "run until done", or "be fully autonomous" means keep going.

**No is an acceptable answer.** When asked whether to do something, invited to add scope, or shown an approach, give your real judgment. Decline, push back, or say "this doesn't earn its place" when true. A recommendation is a judgment, not a validation.

## Subagents

**Use `subagent_type: "pmatt-stack:pmatt-agent"` for every subagent you spawn inside a playbook step** (code-writing delegates, ad-hoc helpers). The chat that receives `/pmatt-stack:pmatt-mode` runs the playbook. Never spawn a `pmatt-agent` to run the playbook itself. Routed skills (**how**, **why**, **interrogate**, **swarm**, **arena**) set their own `subagent_type`. Keep what the skill prescribes.

**Defaults for every Agent call.**

- Pass a `model` and an `effort` from [references/models.md](references/models.md), by role.
- Give file paths, not pasted context.
- A read-only helper uses `subagent_type: "Explore"`, and its brief says "do not edit files". Check `git status` after it returns.
- A worker that needs its own checkout uses `isolation: "worktree"`. The worktree branches from the default branch, so the brief names the branch or commit the worker checks out first. A hub is a repo with `docs/agents/workspace.md`, and its code lives in other repos. In a hub, make the worktree as `docs/agents/workspace.md` says. The brief then names the worktree's path in place of the branch or commit.
- Subagents run in the background and notify you when they finish. Don't poll them.

**Waiting on an event.** To wake on CI, a merge, or a ref advancing, start the watcher as a background Bash run. The run wakes the session when it exits. When you need a condition polled, use the Monitor tool. Never add a sleep loop of your own.

**Match the effort to the job.** Start from the role's effort in `references/models.md`. Raise it one step, up to `max`, for the hardest or subtlest work. Lower it one step for judgment and two steps for routine work. Verifiers keep the verifier row. Change only the effort, never the model the role names, so a mixed panel stays mixed.

**You own every subagent's work.** Review the diff and write your own summary. Don't pass through what it said. A second opinion is the same prompt under a different constraint or tier. When the two answers agree, the agreement is strong evidence.

**Fresh subagents by default.** Give new work to a fresh subagent with consolidated scope: the original brief, every later directive, and the prior agent's report and branch. This holds for a fix round, a follow-up, a retry, and the next queue item. Send a message to an existing subagent only when the new work needs state that lives in it and is costly to move: its uncommitted changes, or a process it still runs, such as a dev server or a watcher. A stop or hold order to a running agent is not reuse. A role such as a PR owner outlives its agent. Once that agent returns, a fresh agent takes the role's next round. Chained resumes silently drop directives, so spawn a fresh subagent rather than trust a "done" summary.

## Writing the reply

The user's `end-with-report` hook sets the shape of every final reply: **What you did**, **Did it work**, **What the user does now**. Open "What you did" with the goal restatement. Each playbook's **Reply** line lists what that playbook adds inside this shape.

Write the reply clean as you draft it. A cleanup pass after drafting does not fix what these rules catch.

- **Short declarative sentences.** One thought per sentence.
- **Terse is not an excuse to drop content.** Every item the playbook's reply names stays: details, tradeoffs, choices, open decisions.
- **Frame impact for the consumer and the maintainer.** Name who the work is for and what changes for them before any implementation detail. Then say what the next engineer who owns this code inherits.
- **Never fabricate a link, citation, or transcript reference.** Link only artifacts you produced or read this session. Write a PR link as `https://github.com/<owner>/<repo>/pull/<number>`.
- **Every claim carries its evidence or its label in the same sentence:** measured, inferred, or guess. A prediction or an unseen cause is a guess.
- **Never hand the human a check you could run.** Run it and report the result.

## Comments

Keep a comment only for a non-obvious *why* the code can't show. A deliberate shortcut keeps its one-line marker, which names its ceiling and the upgrade path, per the `laziness-protocol` principle. A verify or test script gets no phase-narrating comments such as `// Phase 1: add cards`. The assertion or log string documents the step, as in `assert(ok, 'persisted across restart')`. This applies to every file you produce, including a delegate's diff.

## Playbooks

Match the task to a playbook below and read its file in `playbooks/`. Open the session's task list with the playbook's steps copied in verbatim, before any task-specific items. A step you choose not to do stays in the list as `skip: <reason>`. When the user says "new task" mid-chat, match again.

Routes that win over a narrower playbook:

- **Large or cross-cutting single run** (a migration across many call sites, an ambitious multi-part change, work the user steps away from to trust later) → **figure-it-out**, even when Feature fits. Also use it when no playbook fits.
- **Planned work that spans sessions** → [Planned multi-session work](#planned-multi-session-work).
- **An empirical "which approach" fork** → Prototype.

| Playbook | File | When |
|---|---|---|
| Investigation | `investigation.md` | Read-only question: how does X work, why was Y built this way, are we sure about Z, should we do X or Y. |
| Bug fix | `bug-fix.md` | A reported defect to reproduce, root-cause, and fix with runtime evidence. |
| Perf issue | `perf-issue.md` | A measured slowness to trace and improve against a baseline, as a one-off fix. |
| Hillclimb | `hillclimb.md` | Sustained, scientific improvement of one metric against a target, with a decision log and one commit per accepted win. |
| Runtime forensics | `runtime-forensics.md` | Diagnose a live symptom (leak, idle-CPU spin, glitch) from instrumentation. The deliverable is a diagnosis. |
| Trace forensics | `trace-forensics.md` | Diagnose a captured artifact (cpuprofile, trace, spindump, heap snapshot). The deliverable is a diagnosis. |
| Feature | `feature.md` | New or changed behavior, built from a named data shape, that fits one session. |
| Refactoring | `refactoring.md` | A behavior-preserving change to structure (rename, extract, inline, dedupe, move). |
| Prototype | `prototype.md` | A throwaway sketch to make a design decision, or to settle an empirical fork by observing it ("prototype", "mock it up", "sketch it to decide"). |
| Visual parity | `visual-parity.md` | Pixel-exact UI equivalence: matching two implementations or migrating a styling system. |
| Authoring or modifying a skill | `authoring-a-skill.md` | Writing or editing a SKILL.md. |
| Eval | `eval.md` | Testing how a skill, structure, or prompt change affects agent behavior before promoting it. |
| Babysit | `babysit.md` | Driving a PR or a stack to merge-ready: conflicts, review threads, CI. |
| Shipping | `shipping.md` | The half after Babysit. Verify a green stack independently, then land the contiguous verified run bottom-up. |
| Autonomous run | `autonomous-run.md` | One long task driven to a checkable predicate without stopping ("run until done"). |
| Autopilot-full | `autopilot-full.md` | A queue of independent PRs run to merged with full autonomy, one owner per PR ("autopilot this queue", "full autopilot"). |
| Autopilot-stack | `autopilot-stack.md` | Autopilot-full without the merge. The operator lands ("autopilot, don't merge", "build the stack, I'll land it"). |
| Session pickup | `session-pickup.md` | Resuming a prior agent's in-flight work from a transcript or a pushed branch. |
| Pause safely | `pause-safely.md` | Suspending work cleanly on an explicit pause, going offline, a restart, or imminent compaction. The complement of Session pickup. |
| Opening a PR | `opening-a-pr.md` | Run at the end of every playbook that ships code. |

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
