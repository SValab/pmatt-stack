---
name: implement
description: Build one ticket or a planned piece of work test-first on a work branch, review it against the pre-ticket commit, open its PR, and finish the ticket.
disable-model-invocation: true
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask. When the ticket has an `## Agent Brief` comment from `triage`, the latest brief is the contract: take the acceptance criteria, the Needs lines, and the out-of-scope list from it, and treat the body and the other comments as background.

When the repo has `docs/agents/workspace.md`, this repo is a hub and the code lives elsewhere. Read the workspace doc. Make a worktree of the code repo on the ticket's `Repo:` line, with a branch named the way the workspace doc says. Do all the work below in that worktree, and run every git command there with `git -C <worktree>`. Push and open PRs the way the workspace doc says.

Outside a hub, when the current branch is the repo's default branch and the repo has a remote, create a branch for the work first, named `<type>/<ticket-slug>` with a Conventional Commits type such as `feat` or `fix`. Work on the current branch when it is already a work branch, or when the repo has no remote.

Before any edit, record the **pre-ticket commit** with `git rev-parse HEAD`. Every later review diffs against it.

Write the **throughput checkpoint** as four items in the session's task list:

- **Blocking first steps.** Run these steps before any fan-out.
- **Independent workstreams.** Run work on disjoint files, services, or layers in parallel. Run work that writes to a shared target in series.
- **Shared mutable state.** By default, split the shared state so each worker writes its own part. Serialize only when a real invariant requires it.
- **Smallest safe decomposition.** If one worker is best, say why.

When an item does not apply, for example because the work touches one file or has no fan-out, write it as `n/a: <reason>`.

Before you write logic, read the `model-in-data`, `laziness-protocol`, and `garden-within-the-diff` principles. For each of the three that changed a choice, name the principle and the choice in the commit message. The review in a later step sorts its findings by the limits in `garden-within-the-diff`, so make only cleanups that fit them.

Call the Skill tool with `pmatt-stack:tdd` where possible, at pre-agreed seams.

When the change replaces or rewrites an existing test, observation, or check, write a strength table: one row for each assertion the old version made, with its file and line, the new check that replaces it, and whether the new check is as strong. When you cannot keep an assertion, that row says why. Under the table, show the red-first run of each new check: what you broke to make the check fail, and the failure the check reported. Add the table to the ticket's comments the way the issue tracker doc says.

Run typechecking regularly, single test files regularly, and the full test suite once at the end. A git worktree has no gitignored files, such as fixtures, credentials, and `.env` files, so tests that need those files skip. A skipped test is not a pass. Name each skipped test, and either copy the missing files into the worktree or run that test from the main checkout.

When the work is a refactor, call the Skill tool with `pmatt-stack:principles` and read `minimize-reader-load.md` for the reader-load test. If the refactor does not lower reader load somewhere, revert it.

Before you commit, call the Skill tool with `pmatt-stack:no-comments` and follow the rest of the Before commit row in `pmatt-rules`. Then commit your work to the work branch.

Then call the Skill tool with `pmatt-stack:code-review` and pass the pre-ticket commit as the fixed point. When you wrote a strength table, pass it as the implementer's report. `code-review` diffs only committed work, so it runs after the commit. Each finding comes back as blocking, garden, spec bug, spec gap, or follow-up, the five kinds in `garden-within-the-diff`:

- Fix each blocking finding, rerun the test files the fixes touch, and commit the fixes.
- When a blocking finding cites a written rule that a script can decide, add a check for that rule in its own commit, so the suite catches the next breach in place of a review. A rule that needs judgment stays with the reviewer. Prefer a rule in a linter the repo already runs, then a test, then a script. Add the check to the repo's check command. When the repo has no check command, create one. In the same commit, fix every place in the repo that already breaks the rule, then run the full suite once, so the check lands green.
- Make each garden finding you take in its own `Tidy: <what>` commit, after the fix commits. After each tidy commit, rerun the test files the tidy touches. Make the tidy commits in one round. Drop each garden finding you do not take, and file no ticket for it.
- File each spec-bug, spec-gap, and follow-up finding as the issue tracker doc says, with the label and in the place that `garden-within-the-diff` gives for its kind. Leave its code out of this change.

Add every fix and every tidy as a new commit. Never change the commit that holds the failing-first test.

Then follow the `formal-*` row in `pmatt-rules` for each `formal-*` skill in `.claude/skills/` whose coverage record names a file that `git diff --name-only <pre-ticket commit>` lists. Report each check as in sync, updated, bug fixed, or blocked.

Then check each criterion that only the running app can show. When the repo has a `verify-<app>` skill in `.claude/skills/`, call the Skill tool with `feature-map`. For each such criterion, use `fmap action run` to run the action whose `outcome` the criterion names, and import the run with `fmap import`. When no action covers the criterion, drive the criterion through the `verify-<app>` skill. Then write an action for the criterion on the `verify-<app>` harness and accept the action, as the `feature-map` skill's actions reference says. When the ticket asks for a `verify-<app>` skill and none exists, call the Skill tool with `pmatt-stack:create-verification-skill` once the app starts, then verify each such criterion the same way. When neither case holds, report each such criterion as unverified. An unverified criterion is unmet.

Then shape the commits as the `pr` skill's Commits step says. Then synchronize the feature map as `pmatt-rules` says for a repo with a `.feature-map/`. Synchronizing records the commit it runs on, so do not rebase afterward. In a hub, do the same when the workspace doc names a feature map for the ticket's code repo. When the map is not synchronized, leave the ticket's criteria as they are.

Then, when the repo has a remote, push the work branch and open its PR, unless the branch already has an open PR. Call the Skill tool with `pmatt-stack:pr`. In a hub, push and open it the way the workspace doc says. When the ticket is a GitHub or GitLab issue, write `Closes #<n>` under **Why** in the body. Opening a PR does not start a babysit. Give the PR link in your final reply, and say that the `pmatt-mode` babysit and shipping playbooks take the PR from there when the user asks.

Finish the ticket the way the issue tracker doc says:

- Tick each acceptance criterion the work meets. When the criteria come from triage's agent brief comment, post a comment that repeats the brief's criteria with each met one ticked.
- When every criterion is met and a PR body closes the ticket, leave the ticket open for the merge to close. Otherwise close the ticket.
- When a criterion is unmet, leave the ticket open, relabel it `ready-for-human`, and comment with what is left and why.

A ticket's **Needs** lines are claims only the full system can prove, so they never block the ticket. Leave them unproved here. List each one in your final reply as "Not checked here: <claim>. Needs <place>." Never report one as passed.
