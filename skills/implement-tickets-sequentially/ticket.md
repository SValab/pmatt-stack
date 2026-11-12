# Implement one ticket

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

These steps are a copy of the `implement` skill, scoped to one ticket. That skill is user-only, so a subagent cannot invoke it.

The parent skill, `implement-tickets-sequentially`, names a folder of tickets. Take one ready ticket from that folder and implement the ticket.

## Steps

1. Find the repo's issue tracker doc. `AGENTS.md` or `CLAUDE.md` points to it. Read the issue tracker doc, and the triage labels doc if the repo has one.
2. Pick the ticket. A ticket is ready when its status is the `ready-for-agent` label and every ticket it lists as blocking it is closed. Take the lowest-numbered ready ticket. If no ticket is ready, skip to step 9 and report `Result: none-ready`.
3. Read the ticket, and only the parts of the spec it names. When the ticket holds an `## Agent Brief` from `triage`, the latest brief is the contract, and its acceptance criteria are the ticket's checklist. When the repo has `docs/agents/workspace.md`, the repo is a hub. In a hub, read the workspace doc. Then make a worktree of the code repo that the ticket's `Repo:` line names, on a branch named the way the workspace doc says. Do every later step in that worktree, and run each git command as `git -C <worktree>`. Record the pre-ticket commit with `git rev-parse HEAD`.
4. Implement the ticket. Before you write logic, read the `model-in-data` and `laziness-protocol` principles. For each of the two that changed a choice, name the principle and the choice in the commit message. Call the Skill tool with `pmatt-stack:tdd` to build the ticket, at the seams the ticket or spec agrees on. Run typechecking and only the test files your change touches. Leave the full suite for step 5. The step is done when every checklist item in the ticket is met and those test files pass.
5. Call the Skill tool with `pmatt-stack:no-comments` and follow the rest of the Before commit row in `pmatt-rules`. Stage your work. Then run the full test suite once. If `AGENTS.md` or `CLAUDE.md` names a script that records a passing tree for the commit hook, such as `sh tests/full.sh`, run that script instead. If the run may take over a minute, start it in the background and wait for the completion notice. Once the run passes, commit the staged tree with no further edits, so the hook sees the tree that passed and skips a second run.
6. Call the Skill tool with `pmatt-stack:code-review` and give it the pre-ticket commit as the fixed point. `code-review` diffs only committed work, so this step comes after the commit in step 5. Fix every finding. Rerun only the test files that the fixes touch. If you fixed any finding, stage the fixes and repeat step 5 for them. Then follow the `formal-*` row in `pmatt-rules` for each `formal-*` skill in `.claude/skills/` whose coverage record names a file that `git diff --name-only <pre-ticket commit>` lists. When a check makes you fix the code, repeat step 5. List each check that ends blocked under `Needs attention`.
7. Verify each checklist item that only the running app can show. When the repo has a `verify-<app>` skill in `.claude/skills/`, call the Skill tool with `feature-map`. For each such item, run `fmap action run` on the action whose `outcome` the item names, then import the run with `fmap import`. When no action covers the item, drive the item through the `verify-<app>` skill. Then write an action for the item on the `verify-<app>` skill's harness and accept the action, as the `feature-map` skill's actions reference says. When no `verify-<app>` skill exists, the ticket asks for one, and the app starts, call the Skill tool with `pmatt-stack:create-verification-skill`, then verify each such item the same way. In every other case, the item is unverified, and an unverified item is unmet. Then synchronize the feature map as `pmatt-rules` says for a repo with a `.feature-map/`. In a hub, do the same when the workspace doc names a feature map for the ticket's code repo. List each obstacle under `Needs attention` as "Map not synchronized: <obstacle>." When the map is not synchronized, leave the checklist items as they are. In a hub, push the ticket's branch and open its PR the way the workspace doc says. For the PR, call the Skill tool with `pmatt-stack:pr`. List the PR link under `Needs attention`.
8. Tick each checklist item in the ticket that your work meets. When every item is ticked, close the ticket the way the issue tracker doc says. When an item is unmet, leave the ticket open, report `Result: blocked`, and name each unmet item under `Needs attention`. Each **Needs** line in the ticket is a claim that only the full system can prove, so a **Needs** line never blocks the ticket. Leave each such claim unproven, and list it under `Needs attention` as "Not checked here: <claim>. Needs <place>."
9. Reply with only this report:

   ```
   Ticket: <path, or none>
   Result: done | blocked | none-ready
   Blocker: <what stopped you and what the user must do, or none>
   Needs attention:
   - <each item the user must decide or follow up, or none>
   ```

   When you cannot finish the ticket, report `Result: blocked`. A test you cannot make pass, a question only the user can answer, and a missing tool or credential each block the ticket. Return such a question to the parent in `Blocker`, and stop. Leave the ticket open, and write the blocker in its comments the way the issue tracker doc says.
