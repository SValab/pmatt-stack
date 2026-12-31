---
name: to-tickets
description: Break a plan, spec, or the current conversation into tracer-bullet tickets with blocking edges and falsifiable acceptance criteria, and publish them to the issue tracker.
disable-model-invocation: true
---

# To Tickets

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Every step below that asks, waits, or confirms follows the headless rule in **pmatt-rules**: return the question to the caller and stop.

Break a plan, spec, or conversation into a set of **tickets**: tracer-bullet vertical slices, each declaring the tickets that **block** it.

The issue tracker and triage label vocabulary should have been provided to you. If not, tell the user to run `/pmatt-stack:setup-pmatt-stack`. In a headless run, return that instruction to the caller and stop.

## Process

### 1. Gather context

Work from whatever is already in the conversation context. If the user passes a reference (a spec path, an issue number or URL) as an argument, fetch it and read its full body and comments.

### 2. Explore the codebase (optional)

If you have not already explored the codebase, do so to understand the current state of the code. Ticket titles and descriptions should use the project's domain glossary vocabulary, and respect ADRs in the area you're touching.

Look for opportunities to prefactor the code to make the implementation easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests): vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Each slice is sized to fit in a single fresh context window
- Any prefactoring should be done first
- Aim for about 1,000 to 1,500 changed lines, tests included

</vertical-slice-rules>

**Size the tickets.** Each ticket pays once for reading, review, checks, and its merge, so a tiny ticket costs far more for each line. In one measured build, tickets under 500 lines took 2.5 times as many minutes for each line as tickets of 1,000 to 1,500 lines. Estimate the lines from a finished change of the same kind.

- **Under about 500 lines:** join the ticket with another one that changes the same files. Leave it alone when the join would add a blocker to either ticket or lengthen the longest chain, or when another ticket waits for this one.
- **Over about 2,000 lines:** split it into two slices that each work on their own.

Give each ticket its **blocking edges**: the other tickets that must complete before it can start. A ticket with no blockers can start immediately.

**Let only blocking edges decide when a ticket starts.** When the spec groups its tickets in batches, a batch decides only when a check of the running app starts. In each ticket, name the batch on a `**Batch:**` line, such as `**Batch:** 3`. Leave out when the ticket may be built.

**Keep the longest chain short.** The longest chain of blocking edges sets the shortest possible build time, however many agents or machines run it. For each edge on that chain, ask what the later ticket needs from the earlier one:

- **Its running behaviour:** keep the edge.
- **Only its shape**, such as a table, a type, or an API: split the earlier ticket. Its first part is the thinnest vertical slice that carries the shape through every layer, such as one field from the page to the database and back. Both the rest of the earlier ticket and the later ticket depend on that slice. A ticket that holds only the table, the type, or the API is a horizontal slice, and breaks the slice rules above.
- **Nothing it needs to run:** the two tickets only touch the same files, or the spec only describes them in that order. Drop the edge, and name the shared files in both tickets.

Give each ticket **falsifiable** acceptance criteria. Each criterion names the command, test, or observation that would fail it: "`npm test -- invoice` fails while a zero-quantity line is accepted", not "invoices are validated". A criterion breaks this rule when it is already true on the base branch, when another ticket owns it, or when it restates the request. When only the running app can show a criterion, name the user journey that fails it: "Fails when: driving the app, a todo added in one tab is missing after a reload". When the repo has a `.feature-map/`, also name the outcome the journey proves: either an existing outcome id that `fmap find` returns, such as `outcome.todo.saved`, or a new outcome in business words for the build to create. The action that proves the criterion then checks that outcome.

**Prove only what this repo can reach.** When a criterion depends on a component outside this repo, such as another team's service, write the criterion against our side of the seam. Either drive our app with that component faked at its seam, or test against the agreed contract. For each claim that only the full system can prove, add a **Needs** line to the ticket that names the place that can prove it: "Needs: staging with the billing service, to show that a paid todo list unlocks." A Needs line is not a criterion. It never blocks the ticket, and no run here marks it passed. When our code cannot run at all without the real component, the seam is missing, so add a prefactor ticket that creates the seam.

**In a hub, give each ticket one code repo.** When the repo has `docs/agents/workspace.md`, this repo is a hub, and the code lives in the code repos that the workspace doc lists. Those code repos are part of this project, not components outside it. Give each ticket a `Repo:` line that names the one code repo it changes. Split a change that spans two code repos into one ticket per code repo, joined by a blocking edge. When a claim needs the changes in both code repos, make it a criterion of the later ticket that the hub's `verify-<app>` skill proves, rather than a Needs line.

**Reach a drivable app early.** A **drivable** ticket is the first one after which the app starts and a user can drive one path end to end. When the work has a UI, a CLI, or a service, and the repo has no app that starts yet, place the drivable ticket as early as the blocking edges allow. Keep it thin: hard-coded data, or a fake behind a real seam for an outside system, is fine as long as the app starts and the one path works. Give it this last criterion: "A `verify-<app>` skill exists and its proof run passes. Fails when: `.claude/skills/verify-<app>/` is missing or its proof run fails." With several surfaces, such as a web UI and a mobile app, give each surface its own drivable ticket. When the work has no surface a user drives, such as a library, skip this rule.

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change (rename a column, retype a shared symbol) whose **blast radius** fans across the whole codebase, so a single edit breaks thousands of call sites at once and no vertical slice can land green. Don't force it into a tracer bullet; sequence it as **expand–contract**. First expand: add the new form beside the old so nothing breaks. Then migrate the call sites over in batches sized by blast radius (per package, per directory), each batch its own ticket blocked by the expand, keeping CI green batch to batch because the old form still exists. Finally contract: delete the old form once no caller remains, in a ticket blocked by every migrate batch. When even the batches can't stay green alone, keep the sequence but let them share an integration branch that all block a final integrate-and-verify ticket; green is promised only there.

### 4. Quiz the user

Present the proposed breakdown as a numbered list. For each ticket, show:

- **Title**: short descriptive name
- **Repo**: in a hub, the code repo it changes
- **Blocked by**: which other tickets (if any) must complete first
- **What it delivers**: the end-to-end behaviour this ticket makes work
- **Acceptance criteria**: each with the command, test, or observation that fails it
- **Needs**: each claim that only the full system can prove, if any

Below the list, name the first drivable ticket, for example: "Nothing can be checked in the running app until ticket 6." If other tickets must come before it, name them.

Then show the longest chain. Write one line `<NN>: <blockers>` per ticket to a file under `.scratch/`, run `node <dir>/scripts/chain.mjs <file>` with `<dir>` as this skill's base directory, and copy the two lines it prints. When fewer tickets can run at once than the user has agents for, apply "Keep the longest chain short" in step 3 again before you ask.

Ask the user:

- Does the granularity feel right? (too coarse / too fine)
- Are the blocking edges correct: does each ticket only depend on tickets that genuinely gate it?
- Should any tickets be merged or split further?
- Can any blocking edge on the longest chain be dropped?

Iterate until the user approves the breakdown. This loop needs a person. In a headless run, return the breakdown and these questions to the caller and stop.

### 5. Publish the tickets to the configured tracker

Publish the approved tickets. **How** depends on the tracker `/pmatt-stack:setup-pmatt-stack` configured; the tickets are the same either way, only the shape of the blocking edges changes:

- **Local files** → write one file per ticket under `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order (blockers first). Each file's "Blocked by" lists the numbers/titles it depends on. Use the per-ticket file template below: one ticket per file, never a single combined file.
- **A real issue tracker (GitHub, Linear, …)** → publish one issue per ticket in dependency order (blockers first) so each ticket's blocking edges can reference real identifiers. Use the platform's native blocking relationship where it has one; otherwise set each ticket's "Blocked by" to the blocking issues. If the source was an existing issue, make each ticket its sub-issue (tracker doc's operation). Apply the `ready-for-agent` triage label unless instructed otherwise; the tickets are agent-grabbable by construction.

Work the **frontier**: any ticket whose blockers are all done. For a purely linear chain that means top to bottom.

Do NOT close or modify any parent issue.

<local-ticket-template>

# <NN>: <Ticket title>

## Summary

Write two to four plain sentences for the person who decides whether this ticket matters. Follow the ticket-body row of **pmatt-rules**.

## For the developer

Write a few sentences for the developer who plans the work: the area of the code, the approach, and the risk.

**What to build:** the end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

**Blocked by:** the numbers/titles of the tickets that gate this one, or "None (can start immediately)".

**Batch:** the ticket's batch, whose check starts when its tickets have merged. Omit this line when the spec has no batches.

**App slot:** the name of the shared slot that runs the app, such as `cell`. Write this line only when the ticket adds a view, or when a criterion needs the running app and no later check proves it.

**Repo:** the code repo this ticket changes. Omit this line outside a hub.

**Status:** ready-for-agent

- [ ] Acceptance criterion 1. Fails when: <command, test, or observation>
- [ ] Acceptance criterion 2. Fails when: <command, test, or observation>

**Needs:** each claim that only the full system can prove, and the place that can prove it. Omit this line when there is none.

</local-ticket-template>

<issue-template>

## Summary

Write two to four plain sentences for the person who decides whether this ticket matters. Follow the ticket-body row of **pmatt-rules**.

## For the developer

Write a few sentences for the developer who plans the work: the area of the code, the approach, and the risk.

## Parent (optional)

The parent issue's title followed by its reference on the tracker.

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective, not layer-by-layer implementation.

**Repo:** the code repo this ticket changes. Omit this line outside a hub.

## Acceptance criteria

- [ ] Criterion 1. Fails when: <command, test, or observation>
- [ ] Criterion 2. Fails when: <command, test, or observation>

## Needs

- Each claim that only the full system can prove, and the place that can prove it. Omit this section when there is none.

## Blocked by

- A reference to each blocking ticket, or "None (can start immediately)". Omit this section when blockers were set as native edges.

</issue-template>

In either form, avoid specific file paths or code snippets: they go stale fast. Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.
