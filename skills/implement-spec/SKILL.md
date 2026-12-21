---
name: implement-spec
description: Build a whole spec on one integration branch, with up to three implementer subagents working the ticket frontier, a review and fix pass per ticket, and a final check of the build in the running app.
disable-model-invocation: true
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks, waits on, or tells the user follows the headless rule in `pmatt-rules`: in a headless run, the question or message goes back to the caller.

If no issue tracker was provided, tell the user to run `/pmatt-stack:setup-pmatt-stack`. The goal is the entire spec implemented on a single **integration branch**, with every ticket resolved the way the issue tracker closes work.

The tickets are a **task graph**, so there is always a **frontier** of tickets ready to start. Track the frontier from your merges: the tracker's blocked-by counts change only when step 10 closes tickets.

Start every subagent with a fresh context, briefed through **context pointers** to the spec, tickets, notes, and commits, never copies. `<dir>` below is this skill's base directory, and each role's brief starts with "Follow `<dir>/references/<role>.md`". Tell each subagent that commits code to skip the feature-map row in `pmatt-rules`: the step 9 verifier runs Synchronize once. Run implementers and fixers in the background, at most three at once counted together. A **heavy run** is a full suite or a TLC or statechart model check, and heavy runs load the CPU more than the agents themselves do. So brief every subagent that starts a heavy run to start it through the gate: `node <dir>/scripts/heavy-gate.mjs --cores <workers> -- <command>`, with `<workers>` set to the run's cores from the facts block. When the facts block gives a run's cores as `exclusive`, the run holds fixed names or ports, such as a local stack's containers: pass `--exclusive` in place of `--cores`, and the run runs alone. The gate kills a run and its child processes after `--timeout <minutes>` (60 by default), then exits 124. The machine has one gate, which every repo and every run on it share. The gate starts a run when the cores of the runs it holds, plus the new run's cores, fit in the machine's cores minus two, which stay free for the agents. Waiting runs start in arrival order, except that a run that fits the free cores starts ahead of the queue while every run ahead of it has waited under 10 minutes (`HEAVY_GATE_BACKFILL_MINUTES`). `merge-ticket.mjs finish` runs its suite through the same gate. A formal skill's single check command takes cores from the gate itself, and only when it must run the checker. So brief subagents to start that command with `HEAVY_GATE=<dir>/scripts/heavy-gate.mjs` set, not through the gate command. Because the gate caps the load, the user may raise the three-agent cap. A background agent's interim message is not its report: wait for its completion notice, and never sleep-poll.

A failure that comes back on a rerun is a bug, never load. Brief every subagent that runs a suite to call the Skill tool with `pmatt-stack:diagnosing-bugs` on the second failure of the same test. Tell it to rerun a failure only to reproduce it.

**Run tiers.** The facts block names four runs from the test plan: **Static** (the checks with no tests, such as typecheck, lint, and format), **Affected** (only the tests a change reaches), **Full** (the suite), and **Slow**. Copy into each role's brief only the commands for its tiers, from the facts block, so the brief never names a command the role does not run:

| Role | Runs |
|---|---|
| Implementer or fixer on a ticket branch | Static and Affected, as often as needed, outside the gate |
| Implementer of the ticket that sets up the check command | also Full once, from a fresh clone |
| Merger; check subagent; fixer on the integration branch after a failed suite | Full once |
| `merge-ticket.mjs finish` | Full once per batch |
| Consolidation subagent, and you at step 9 | Full and Slow, as step 9 says |

One Full run per merge batch is the safety net, so a ticket's Full run before the merge buys nothing but queue time.

When the repo has `docs/agents/workspace.md`, it is a hub: read `<dir>/references/hub.md` before step 1.

## Assume the session dies

- Keep a **run log** at `.scratch/<spec-slug>/run-log.md` in the main checkout, laid out as `<dir>/references/run-log.md` shows. Re-read its facts block after every compaction, before you act on a default. Change its tables only through `<dir>/scripts/run-log.mjs`: a hand edit that misses its row fails silently. Add each subagent with its **stuck-after** time, and set its state when it reports. Record every agent's change to a live system.
- When a subagent passes its stuck-after time and `git log` and `git status` in its worktree show no new work, stop it, record the stop, and start a fresh one on the same ticket.
- Make each status report prove progress, not only that processes exist. Give each running agent and heavy run the age of its newest log line or commit, and give the age of the gate's oldest held run. Before you tell the user anything is safe to stop, list every background task still running, timers included.
- Save each brief to `.scratch/<spec-slug>/briefs/<seq>-<role>.md` before the spawn, and each report to `reports/<seq>-<role>.md` beside it. A fresh session resumes from these files, the run log, and the integration branch.
- When the harness flags a subagent's result with a security warning, read the flagged action in its transcript (`<session-id>/subagents/agent-<id>.jsonl`) before you clear it, and tell the user.

## Steps

1. Read the spec and tickets to understand the task graph.

2. **Explore first.** Spawn an **exploration subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`, briefed with `explorer.md`. Record in the run log each uncovered pattern it reports, with one owner (a ticket brief, the step 9 verifier, or "deferred: <reason>"), and each shared piece with its ticket. Start the first implementer only after it finishes.

3. Fill the facts block, with its run tiers taken from the explorer's report. When the repo has no Static or Affected command, write each missing one now, as the layout in `<dir>/../tdd/test-plan.md` says, and commit it with the test plan. Create the integration branch and push it. On it, gitignore `.claude/worktrees/` and `.scratch/`, exclude both folders from every repo-wide lint, typecheck, test glob, and scan, and commit. When the full run goes over the test plan's budget, make it fast first, as "Keep the suite fast" in `<dir>/../tdd/test-plan.md` says. When that needs a decision only the user can make, ask at once, with the projection: suite minutes times tickets. For a draft PR, follow `pr.md`. In one message, ask the user for every item the tickets' "Fails when" lines need that only the user can supply.

4. **Build the shared pieces first** (the `foundational-thinking` principle): add each to its ticket's brief, and start the rest of the frontier after those tickets merge.

   Start a fresh **implementer subagent** for each frontier ticket, up to the cap, with `subagent_type: "pmatt-stack:pmatt-agent"` and `isolation: "worktree"`. Brief it with `implementer.md`, the ticket, the integration branch, the ticket branch `<integration>-<NN>-<slug>`, the notes folder, the Static and Affected commands, the files parallel tickets share as files to leave alone, the `run-log.mjs <run-log> rules` output as the rules cited so far, and the fresh-clone run for the first ticket that sets up the check command.

5. **Review each ticket.** When an implementer reports `done`, call the Skill tool with `pmatt-stack:code-review` on its branch, with the integration branch tip as the fixed point and the report's path, running git as `git -C <worktree>`. When it returns a blocking or garden finding, spawn a fresh **fixer subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` and no isolation, briefed with `fixer.md`, the ticket, branch, worktree, findings, the Static and Affected commands, and files to leave alone.

   **Stop rule:** one review and one fix pass per ticket. Never review the fixer's work. Put a disputed finding whose fix needs a spec change to the user before the ticket merges. When a finding cites a documented standard, decide whether it stands, and record the decision in `CODING_STANDARDS.md` when you merge. When a subagent reports `blocked`, record the blocker, leave the ticket open, and work the rest of the frontier.

   **Turn a repeated breach into a check.** For each written rule a blocking finding cites, run `run-log.mjs <run-log> cite <rule> <ticket>`. When it prints 2 and a script could decide the rule, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"` and `isolation: "worktree"`, briefed with `check.md`, the rule, and branch `<integration>-check-<slug>`, and merge its branch like a ticket's. When it prints 2 and only judgement can decide the rule, add an example under the rule in `CODING_STANDARDS.md` on the integration branch: the hunk the second finding quotes, beside the fix the review asked for. The frontier keeps moving meanwhile.

6. **Merge in batches yourself**, one batch at a time, on the integration branch in the main checkout. A batch is every reviewed ticket branch that is ready, up to four. Merge it with `node <dir>/scripts/merge-ticket.mjs merge <ticket-branch>...`. The script aborts the merge of each branch that conflicts, skips that branch, and exits 3 when any branch conflicted. Finish the clean merges first, then spawn a **merger subagent** for each conflicting branch, one at a time, with `subagent_type: "pmatt-stack:pmatt-agent"` and no isolation, briefed with `merger.md` and the ticket branch. Run `finish` on each branch a merger merges as a batch of one.

   Then run `node <dir>/scripts/merge-ticket.mjs finish <run-log> <ticket> <ticket-branch> <worktree>... --passed <sha>` in the background, with one `<ticket> <ticket-branch> <worktree>` triple per merge, in merge order. `<sha>` is the commit a merger or check subagent reports the full suite passed at, and it counts only when it is the integration branch tip. A merger's fix commits on top of its merge are part of its batch of one. Drop `--passed` when none did. `finish` runs the suite once on the batch, records each merge, pushes, and removes the worktrees. When the suite fails on a batch of two or more, `finish` bisects: it finds the first merge that fails, resets the integration branch to the merge before it, records and pushes the merges that passed, and prints the ticket that broke the suite and the tickets to merge again. Spawn a fixer on the breaking ticket's branch, and put the tickets after it in the next batch. When the facts block's `Confirm command` is not `none`, `finish` also runs that command on the last passing merge, commits the sync lines the command moved in a commit of their own, and pushes that commit too. Ticket branches never move a formal skill's sync commit, so outside a hub this confirm step is the only place it moves. After `finish` reports, start the frontier tickets the batch opened, and the next batch. When the suite fails on a batch of one, spawn a fixer on the integration branch in the main checkout, and hold merges until it reports.

   **Create the verification skill when the app first starts**, through one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`, as `<dir>/references/verification-skill.md` says.

7. **Tick the ticket.** On the local Markdown tracker, run `node <dir>/scripts/tick.mjs <ticket> <report>...` with the ticket's reports in order: it ticks each criterion the last report's `## Done` list copies, and appends every report's `## Comments`. On exit 1, tick by hand only a Done item whose meaning matches its criterion. On another tracker, tick and comment the way the tracker doc says. When reports list spec-bug, spec-gap, or follow-up findings, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`, for one or several tickets, to file each where `garden-within-the-diff` puts its kind and link it in a ticket comment. A finding about a shape two tickets duplicate goes under the run log's Duplicate shapes instead.

8. When the merge changed the **frontier**, start implementers on the new tickets, up to the cap. A spec-bug ticket labelled `ready-for-agent` joins the frontier. Never build a ticket labelled `needs-info` or `ready-for-human`, or a backlog item.

9. **Consolidate, then verify in the running app.** Once every ticket is merged or blocked, spawn one **consolidation subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` and no isolation, briefed with `consolidation.md` and the last merge's suite count and minutes. It folds the duplicate shapes and consolidates the spec's tests. When the facts block names a Slow command or a Deep formal command, run each once after the consolidation: the Slow command through the gate, and the Deep formal command with `HEAVY_GATE` set. A deep formal failure is a bug finding: spawn a fixer on the integration branch, as for a failed suite. Then spawn the **verifier subagent** as `<dir>/references/verifier.md` says, push, and run `tick.mjs` on each Done file it writes. When a criterion fails, or no `verify-<app>` skill exists for a criterion only the running app can show, leave its ticket open and relabel it `ready-for-human`.

10. With a draft PR, finish it as `pr.md` says. Without one, resolve each merged ticket whose criteria are all ticked. Then tell the user what `<dir>/references/closing.md` lists.
