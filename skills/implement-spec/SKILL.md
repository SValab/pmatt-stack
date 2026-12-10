---
name: implement-spec
description: Build a whole spec on one integration branch, with up to three implementer subagents working the ticket frontier, a review and fix pass per ticket, and a final check of the build in the running app.
disable-model-invocation: true
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks, waits on, or tells the user follows the headless rule in `pmatt-rules`: in a headless run, the question or message goes back to the caller.

If no issue tracker was provided, tell the user to run `/pmatt-stack:setup-pmatt-stack`. The goal is the entire spec implemented on a single **integration branch**, with every ticket resolved the way the issue tracker closes work.

The tickets are a **task graph**, so there is always a **frontier** of tickets ready to start. Track the frontier from your merges: the tracker's blocked-by counts change only when step 10 closes tickets.

Start every subagent with a fresh context, briefed through **context pointers** to the spec, tickets, notes, and commits, never copies. `<dir>` below is this skill's base directory, and each role's brief starts with "Follow `<dir>/references/<role>.md`". Tell each subagent that commits code to skip the feature-map row in `pmatt-rules`: the step 9 verifier runs Synchronize once. Run implementers and fixers in the background, at most three at once counted together. A **heavy run** is a full suite or a TLC or statechart model check, and heavy runs load the CPU more than the agents themselves do. So brief every implementer, fixer, merger, and check subagent to start each heavy run through the gate: `node <dir>/scripts/heavy-gate.mjs --name <integration-branch> -- <command>`. The gate lets two of the run's heavy runs go at once and makes the rest wait. `merge-ticket.mjs finish` runs its suite through the same gate. A formal skill's single check command takes a slot only when it must run the checker, so brief subagents to start it without the gate command, with `HEAVY_GATE=<dir>/scripts/heavy-gate.mjs` and `HEAVY_GATE_NAME=<integration-branch>` set. Because the gate caps the load, the user may raise the three-agent cap. A background agent's interim message is not its report: wait for its completion notice, and never sleep-poll.

When the repo has `docs/agents/workspace.md`, it is a hub: read `<dir>/references/hub.md` before step 1.

## Assume the session dies

- Keep a **run log** at `.scratch/<spec-slug>/run-log.md` in the main checkout, laid out as `<dir>/references/run-log.md` shows. Re-read its facts block after every compaction, before you act on a default. Change its tables only through `<dir>/scripts/run-log.mjs`: a hand edit that misses its row fails silently. Add each subagent with its **stuck-after** time, and set its state when it reports. Record every agent's change to a live system.
- When a subagent passes its stuck-after time and `git log` and `git status` in its worktree show no new work, stop it, record the stop, and start a fresh one on the same ticket.
- Save each brief to `.scratch/<spec-slug>/briefs/<seq>-<role>.md` before the spawn, and each report to `reports/<seq>-<role>.md` beside it. A fresh session resumes from these files, the run log, and the integration branch.
- When the harness flags a subagent's result with a security warning, read the flagged action in its transcript (`<session-id>/subagents/agent-<id>.jsonl`) before you clear it, and tell the user.

## Steps

1. Read the spec and tickets to understand the task graph.

2. **Explore first.** Spawn an **exploration subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`, briefed with `explorer.md`. Record in the run log each uncovered pattern it reports, with one owner (a ticket brief, the step 9 verifier, or "deferred: <reason>"), and each shared piece with its ticket. Start the first implementer only after it finishes.

3. Fill the facts block. Create the integration branch and push it. On it, gitignore `.claude/worktrees/`, exclude that folder from every repo-wide lint, typecheck, and test glob, and commit. When the full run goes over the test plan's budget, make it fast first, as "Keep the suite fast" in `<dir>/../tdd/test-plan.md` says. When that needs a decision only the user can make, ask at once, with the projection: suite minutes times tickets. For a draft PR, follow `pr.md`. In one message, ask the user for every item the tickets' "Fails when" lines need that only the user can supply.

4. **Build the shared pieces first** (the `foundational-thinking` principle): add each to its ticket's brief, and start the rest of the frontier after those tickets merge.

   Start a fresh **implementer subagent** for each frontier ticket, up to the cap, with `subagent_type: "pmatt-stack:pmatt-agent"` and `isolation: "worktree"`. Brief it with `implementer.md`, the ticket, the integration branch, the ticket branch `<integration>-<NN>-<slug>`, the notes folder, the files parallel tickets share as files to leave alone, the `run-log.mjs <run-log> rules` output as the rules cited so far, and the fresh-clone run for the first ticket that sets up the check command.

5. **Review each ticket.** When an implementer reports `done`, call the Skill tool with `pmatt-stack:code-review` on its branch, with the integration branch tip as the fixed point and the report's path, running git as `git -C <worktree>`. When it returns a blocking or garden finding, spawn a fresh **fixer subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` and no isolation, briefed with `fixer.md`, the ticket, branch, worktree, findings, and files to leave alone.

   **Stop rule:** one review and one fix pass per ticket. Never review the fixer's work. Put a disputed finding whose fix needs a spec change to the user before the ticket merges. When a finding cites a documented standard, decide whether it stands, and record the decision in `CODING_STANDARDS.md` when you merge. When a subagent reports `blocked`, record the blocker, leave the ticket open, and work the rest of the frontier.

   **Turn a repeated breach into a check.** For each written rule a blocking finding cites, run `run-log.mjs <run-log> cite <rule> <ticket>`. When it prints 2 and a script could decide the rule, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"` and `isolation: "worktree"`, briefed with `check.md`, the rule, and branch `<integration>-check-<slug>`, and merge its branch like a ticket's. The frontier keeps moving meanwhile.

6. **Merge it yourself**, one merge at a time, on the integration branch in the main checkout: `node <dir>/scripts/merge-ticket.mjs merge <ticket-branch>`. Exit 3 means a conflict, already aborted: spawn a **merger subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` and no isolation, briefed with `merger.md` and the ticket branch.

   Then run `node <dir>/scripts/merge-ticket.mjs finish <run-log> <ticket> <ticket-branch> <worktree> --passed <sha>` in the background. `<sha>` is the commit a merger or check subagent reports the full suite passed at. Drop `--passed` when none did. `finish` runs the suite when needed, records the merge, pushes, and removes the worktree. When the facts block's `Confirm command` is not `none`, `finish` also runs that command on the merge, commits the sync lines the command moved in a commit of their own, and pushes that commit too. Ticket branches never move a formal skill's sync commit, so outside a hub this confirm step is the only place it moves. Meanwhile, start the frontier tickets the merge opened. Start the next merge after `finish` reports. When the suite fails, spawn a fixer on the integration branch in the main checkout, and hold merges until it reports.

   **Create the verification skill when the app first starts**, through one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`, as `<dir>/references/verification-skill.md` says.

7. **Tick the ticket.** On the local Markdown tracker, run `node <dir>/scripts/tick.mjs <ticket> <report>...` with the ticket's reports in order: it ticks each criterion the last report's `## Done` list copies, and appends every report's `## Comments`. On exit 1, tick by hand only a Done item whose meaning matches its criterion. On another tracker, tick and comment the way the tracker doc says. When reports list spec-bug, spec-gap, or follow-up findings, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`, for one or several tickets, to file each where `garden-within-the-diff` puts its kind and link it in a ticket comment. A finding about a shape two tickets duplicate goes under the run log's Duplicate shapes instead.

8. When the merge changed the **frontier**, start implementers on the new tickets, up to the cap. A spec-bug ticket labelled `ready-for-agent` joins the frontier. Never build a ticket labelled `needs-info` or `ready-for-human`, or a backlog item.

9. **Consolidate, then verify in the running app.** Once every ticket is merged or blocked, spawn one **consolidation subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` and no isolation, briefed with `consolidation.md` and the last merge's suite count and minutes. It folds the duplicate shapes and consolidates the spec's tests. When the facts block names a Slow command, run it once after the consolidation. Then spawn the **verifier subagent** as `<dir>/references/verifier.md` says, push, and run `tick.mjs` on each Done file it writes. When a criterion fails, or no `verify-<app>` skill exists for a criterion only the running app can show, leave its ticket open and relabel it `ready-for-human`.

10. With a draft PR, finish it as `pr.md` says. Without one, resolve each merged ticket whose criteria are all ticked. Then tell the user what `<dir>/references/closing.md` lists.
