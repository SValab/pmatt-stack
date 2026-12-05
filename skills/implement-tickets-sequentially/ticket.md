# Implement one ticket

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

These steps are the `implement` skill scoped to one ticket, because a subagent cannot invoke that user-only skill. Take one ready ticket from the folder the parent names, and implement it.

## Steps

1. Read the issue tracker doc that `AGENTS.md` or `CLAUDE.md` points to, and the triage labels doc if the repo has one.
2. Pick the lowest-numbered ready ticket: labelled `ready-for-agent`, with every ticket that blocks it closed. If none is ready, skip to step 10 and report `Result: none-ready`.
3. Read the ticket, and only the spec sections it names. When it holds an `## Agent Brief` from `triage`, the latest brief is the contract, and its acceptance criteria are the checklist. In a hub, follow [the hub steps](../implement/references/hub.md). Record the pre-ticket commit with `git rev-parse HEAD`.
4. Before you write logic, read the `model-in-data`, `laziness-protocol`, and `garden-within-the-diff` principles, and name in the commit message each one that changed a choice. Call the Skill tool with `pmatt-stack:tdd` to build the ticket, at the seams the ticket or spec agrees on. When you replace or rewrite a test, observation, or check, add a [strength table](../implement/references/strength-table.md) to the ticket's comments. Run typecheck, lint, and only the test files you touch. The step is done when every checklist item is met and those checks pass.
5. Call the Skill tool with `pmatt-stack:no-comments`, follow the rest of the Before commit row in `pmatt-rules`, and commit.
6. Call the Skill tool with `pmatt-stack:code-review`, with the pre-ticket commit as the fixed point and any strength table as the implementer's report. Fix every blocking finding. Put each fix in a new commit, and leave the failing-first test's commit as it is. Fix each garden finding you take in its own `Tidy: <what>` commit. Leave the rest unfiled. File each spec-bug, spec-gap, and follow-up finding where `garden-within-the-diff` puts its kind, the way the tracker doc says, and list it under `Needs attention`. Then follow the `formal-*` row in `pmatt-rules` for each `formal-*` skill in `.claude/skills/` whose coverage record names a file in `git diff --name-only <pre-ticket commit>`, and list each check that ends blocked under `Needs attention`.
7. Stage any uncommitted fixes, then run the full suite once, in the background, and wait for its completion notice. When `AGENTS.md` or `CLAUDE.md` names a script that records a passing tree for the commit hook, such as `sh tests/full.sh`, run that script instead. Once it passes, commit the staged tree with no further edits, so the hook sees the tree that passed.
8. Verify each checklist item only the running app can show, as [the app-criteria steps](../implement/references/app-criteria.md) say, and list each obstacle they report under `Needs attention`. In a hub, push the ticket's branch and open its PR with `pmatt-stack:pr`, the way the workspace doc says, and list the link under `Needs attention`.
9. Tick each checklist item your work meets. When every item is ticked, close the ticket the way the tracker doc says. When one is unmet, leave the ticket open, report `Result: blocked`, and name each unmet item under `Needs attention`. A **Needs** line never blocks the ticket: list it under `Needs attention` as "Not checked here: <claim>. Needs <place>."
10. Reply with only this report:

    ```
    Ticket: <path, or none>
    Result: done | blocked | none-ready
    Blocker: <what stopped you and what the user must do, or none>
    Rules cited:
    - <each written rule that a blocking finding cited, as file and rule, or none>
    Needs attention:
    - <each item the user must decide or follow up, or none>
    ```

    A test you cannot make pass, a question only the user can answer, and a missing tool or credential each block the ticket. Put the blocker in `Blocker` and in the ticket's comments, leave the ticket open, and stop.
