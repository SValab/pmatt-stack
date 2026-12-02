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
| Your reply in chat | The rules in [Writing the reply](#writing-the-reply). |
| A PR-status request ("babysit this", "get it green", "address the review comments", "check on PR X", "anything outstanding on X") | The Babysit playbook. Declare its mode before polling. Opening a PR never triggers it. |
| Asked to land or ship a green stack | The Shipping playbook. Green is not safe. Nothing gets armed before an independent per-PR verdict, and only the contiguous verified run from the root lands. |
| A review bot commented (Claude, Copilot, CodeRabbit, a security reviewer) | Skeptical posture. Triage each thread as fix, dismiss, or ask, per [references/review-bot-triage.md](references/review-bot-triage.md). Dismiss noise with a concrete reason instead of churning code. |
| Planned work that spans sessions | Route to a flow skill per [Planned multi-session work](#planned-multi-session-work). |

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

The user's `end-with-report` hook sets the shape of every final reply: **What you did**, **Did it work**, **What the user does now**. Open "What you did" with the goal restatement that **pmatt-rules** requires. Each playbook's **Reply** line lists what that playbook adds inside this shape.

Write the reply clean as you draft it. A cleanup pass after drafting does not fix what these rules catch.

- **Short declarative sentences.** One thought per sentence.
- **Terse is not an excuse to drop content.** Every item the playbook's reply names stays: details, tradeoffs, choices, open decisions.
- **Frame impact for the consumer and the maintainer.** Name who the work is for and what changes for them before any implementation detail. Then say what the next engineer who owns this code inherits.
- **Never fabricate a link, citation, or transcript reference.** Link only artifacts you produced or read this session. Write a PR link as `https://github.com/<owner>/<repo>/pull/<number>`.
- **Every claim carries its evidence or its label in the same sentence:** measured, inferred, or guess. A prediction or an unseen cause is a guess.
- **Never hand the human a check you could run.** Run it and report the result.

## Playbooks

Match the task to a playbook below and read its file in `playbooks/`. Open the session's task list with the playbook's steps copied in verbatim, before any task-specific items. A step you choose not to do stays in the list as `skip: <reason>`. When the user says "new task" mid-chat, match again.

Routes that win over a narrower playbook:

- **Large or cross-cutting single run** (a migration across many call sites, an ambitious multi-part change, work the user steps away from to trust later) → **figure-it-out**, even when Feature fits. Also use it when no playbook fits.
- **Planned work that spans sessions** → [Planned multi-session work](#planned-multi-session-work).
- **An empirical "which approach" fork** → Prototype.
- **An open-ended "how should we solve X" request with no direction picked** ("thoughts and ideas", "how could we fix this") → **idea-refine** first, then Investigation to ground the chosen direction in the code.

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
| Autonomous run | `autonomous-run.md` | Waiting and stopping while one long task runs unattended to a checkable predicate ("run until done"). **figure-it-out** designs the run. |
| Autopilot-full | `autopilot-full.md` | A queue of independent PRs run to merged with full autonomy, one owner per PR ("autopilot this queue", "full autopilot"). |
| Autopilot-stack | `autopilot-stack.md` | Autopilot-full without the merge. The operator lands ("autopilot, don't merge", "build the stack, I'll land it"). |
| Session pickup | `session-pickup.md` | Resuming a prior agent's in-flight work from a transcript or a pushed branch. A handoff in `.scratch/handoff.md` goes to `/pmatt-stack:recall`. |
| Pause safely | `pause-safely.md` | Suspending work cleanly on an explicit pause, going offline, a restart, or imminent compaction. The complement of Session pickup. |
| Opening a PR | `opening-a-pr.md` | Run at the end of every playbook that ships code. |

Some tasks have no playbook file. Route them straight to the skills that own them:

| Task | Route |
|---|---|
| Reviewing someone else's PR or branch | **code-review**. Add **interrogate** for a contested design and **blast-radius** for what the change could break outside its diff. Post to the PR only when the user asks. |
| Writing or editing docs (README, guide, user docs) | **writing-files**. Add **writing-for-agents** for agent instructions, such as `CLAUDE.md` or `AGENTS.md`. A glossary or an ADR goes to **domain-modeling**. A skill goes to the Authoring or modifying a skill playbook. Run the Opening a PR playbook when the docs ship. |
| A question whose answer lives outside this repo (docs, APIs, specs, papers) | **research**. A question about how this repo's code works goes to the Investigation playbook. |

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
