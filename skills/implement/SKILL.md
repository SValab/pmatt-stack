---
name: implement
description: Build one ticket or a planned piece of work test-first, commit it, review it against the pre-ticket commit, and finish the ticket.
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

When the repo has `docs/agents/workspace.md`, this repo is a hub and the code lives elsewhere. Read the workspace doc. Make a worktree of the code repo on the ticket's `Repo:` line, with a branch named the way the workspace doc says. Do all the work below in that worktree, and run every git command there with `git -C <worktree>`. Push and open PRs the way the workspace doc says.

Before any edit, record the **pre-ticket commit** with `git rev-parse HEAD`. Every later review diffs against it.

Write the **throughput checkpoint** as four items in the session's task list:

- **Blocking first steps.** Run these steps before any fan-out.
- **Independent workstreams.** Run work on disjoint files, services, or layers in parallel. Run work that writes to a shared target in series.
- **Shared mutable state.** By default, split the shared state so each worker writes its own part. Serialize only when a real invariant requires it.
- **Smallest safe decomposition.** If one worker is best, say why.

When an item does not apply, for example because the work touches one file or has no fan-out, write it as `n/a: <reason>`.

Before you write logic, call the Skill tool with "principles" and read `model-in-data.md` and `laziness-protocol.md` in full. Choose the data shape before you write the first conditional. Make the smallest change that does the work. For each of these two principles that changed a choice, name the principle and the choice in the commit message.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking regularly, single test files regularly, and the full test suite once at the end. A git worktree has no gitignored files, such as fixtures, credentials, and `.env` files, so tests that need those files skip. A skipped test is not a pass. Name each skipped test, and either copy the missing files into the worktree or run that test from the main checkout.

When the work is a refactor, call the Skill tool with "principles" and read `minimize-reader-load.md` for the reader-load test. If the refactor does not lower reader load somewhere, revert it.

Commit your work to the current branch.

Then call the Skill tool with "code-review" and pass the pre-ticket commit as the fixed point. `code-review` diffs only committed work, so it runs after the commit. Fix each finding, rerun the test files the fixes touch, and commit the fixes.

Then keep the formal checks in step with the code. For each `formal-*` skill in `.claude/skills/` whose coverage record names a file that `git diff --name-only <pre-ticket commit>` lists, call the Skill tool with that skill and run its check. When the work alters what the check describes, update the verification and its sync commit as the skill says, and commit the update on its own. When the check finds a bug in the new code, fix the code and run the check again. Report each check as in sync, updated, bug fixed, or blocked.

Then check each criterion that only the running app can show. When the repo has a `verify-<app>` skill in `.claude/skills/`, call the Skill tool with `feature-map`. For each such criterion, use `fmap action run` to run the action whose `outcome` the criterion names, and import the run with `fmap import`. When no action covers the criterion, drive the criterion through the `verify-<app>` skill. Then write an action for the criterion on the `verify-<app>` harness and accept the action, as the `feature-map` skill's actions reference says. When the ticket asks for a `verify-<app>` skill and none exists, call the Skill tool with "create-verification-skill" once the app starts, then verify each such criterion the same way. When neither case holds, report each such criterion as unverified. An unverified criterion is unmet.

Then, when the repo has a `.feature-map/`, or the workspace doc names a feature map for the ticket's code repo, call the Skill tool with `feature-map` and run its Synchronize mode with `HEAD` checked out. Run it without asking the user. Commit the map's changes. When Synchronize cannot finish, leave its revision open, run `fmap checkpoint`, and commit the map's changes. List each obstacle in your final reply as "Map not synchronized: <obstacle>." When the map is not synchronized, leave the ticket's criteria as they are.

Finish the ticket the way the issue tracker doc says:

- Tick each acceptance criterion the work meets.
- When every criterion is met, close the ticket.
- When a criterion is unmet, leave the ticket open, relabel it `ready-for-human`, and comment with what is left and why.

A ticket's **Needs** lines are claims only the full system can prove, so they never block the ticket. Leave them unproved here. List each one in your final reply as "Not checked here: <claim>. Needs <place>." Never report one as passed.
