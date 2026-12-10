---
name: implement
description: Build one ticket or a planned piece of work test-first on a work branch, review it against the pre-ticket commit, open its PR, and finish the ticket.
disable-model-invocation: true
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`.

If the user passes a ticket reference, fetch it, and its spec if any, from the issue tracker, and state its title before starting. If the reference is ambiguous, ask. When the ticket has an `## Agent Brief` comment from `triage`, the latest brief is the contract.

If `docs/agents/workspace.md` exists, follow [references/hub.md](references/hub.md). Elsewhere, when you are on the default branch and the repo has a remote, first create a branch named `<type>/<ticket-slug>`, with a Conventional Commits type. Record the **pre-ticket commit** with `git rev-parse HEAD` before any edit.

Write the **throughput checkpoint** in the task list: blocking first steps, independent workstreams, shared mutable state, and the smallest safe decomposition, each `n/a: <reason>` when it does not apply.

Before you write logic, read the `model-in-data`, `laziness-protocol`, and `garden-within-the-diff` principles, and name in the commit message each one that changed a choice. For a refactor, read `minimize-reader-load.md` too, and revert it unless it lowers reader load somewhere. Call the Skill tool with `pmatt-stack:tdd` where possible, at pre-agreed seams. When you replace or rewrite a test, observation, or check, add a [strength table](references/strength-table.md) to the ticket's comments.

While you build, run only the test files you touch and the static checks (typecheck, lint). A skipped test is not a pass: a worktree lacks gitignored fixtures and `.env` files, so copy them in or run that test from the main checkout.

Before you commit, call the Skill tool with `pmatt-stack:no-comments` and follow the rest of the Before commit row in `pmatt-rules`, then commit.

Then call the Skill tool with `pmatt-stack:code-review`, with the pre-ticket commit as the fixed point and any strength table as the implementer's report. Commit the fixes on top, leaving the failing-first test's commit unchanged:

- Fix each blocking finding. When it cites a written rule a script can decide, add a check for that rule to the check command, creating it if needed (linter rule, else test, else script), and fix every existing breach in the same commit.
- Make each garden finding you take in its own `Tidy: <what>` commit. Leave the rest unfiled.
- File each spec-bug, spec-gap, and follow-up finding where `garden-within-the-diff` puts its kind.

Follow the `formal-*` row in `pmatt-rules` for each `formal-*` skill in `.claude/skills/` whose coverage record names a file in `git diff --name-only <pre-ticket commit>`. Then run the full suite once, the test plan's Slow run when `CODING_STANDARDS.md` names one, and each such skill's `deep` tier when its model changed since the last `deep` pass.

Shape the commits as the `pr` skill's Commits step says. Then verify each criterion only the running app can show, as [references/app-criteria.md](references/app-criteria.md) says. Do not rebase afterward.

When the repo has a remote and the branch has no open PR, push and open one with `pmatt-stack:pr`, with `Closes #<n>` under **Why** for a GitHub or GitLab issue. Give the link. The `pmatt-mode` babysit and shipping playbooks take the PR on request.

Finish the ticket as the issue tracker doc says. Tick each criterion met, in a comment that repeats triage's brief when the criteria come from it. When all are met and a PR closes the ticket, leave it open for the merge. Otherwise, close it. When one is unmet, leave it open, relabel it `ready-for-human`, and comment what is left. List each **Needs** line in your reply as "Not checked here: <claim>. Needs <place>." It never blocks the ticket.
