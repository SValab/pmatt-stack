---
name: implement-spec
description: Build a whole spec on one integration branch, with up to three implementer subagents working the ticket frontier, a review and fix pass per ticket, and a final check of the build in the running app.
disable-model-invocation: true
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks, waits on, or tells the user follows the headless rule in `pmatt-rules`: in a headless run, the question or message goes back to the caller.

You have been provided a spec. This spec should have tickets associated with it, describing how to implement the spec.

The issue tracker should have been provided to you. If not, tell the user to run `/pmatt-stack:setup-pmatt-stack`.

The goal is the entire spec implemented on a single **integration branch**, with every ticket resolved the way the issue tracker closes work.

The tickets are not a list of steps. They are a **task graph** with blocking relationships between them. This means there is always a **frontier** of tickets which are ready to be grabbed. Track the frontier yourself from your merges. The tracker's blocked-by counts change only when a ticket closes, and tickets close only in step 10.

Start every subagent with a fresh context window. Brief each subagent that commits code to skip the feature-map row in `pmatt-rules`: the step 9 verifier runs Synchronize once, on the integration branch tip.

Communication to and from subagents should be sparse. Communicate primarily through **context pointers**: to the spec, tickets, research notes, and previous commits. Don't duplicate information already available via pointers.

**Implementer subagents** should be run in the background where possible for maximum concurrency. Run at most three implementers and fixers at once, counted together. A fourth competes for the CPU and slows every test run.

## Assume the session dies

A long run can outlive its session. Keep the run in a state that a fresh session can resume:

- Push the integration branch as soon as it exists, and again after every merge. When the run log's facts block says there is no remote, skip every push in this skill.
- Keep a **run log** at `.scratch/<spec-slug>/run-log.md` in the main checkout. Open it with a **facts block**: environment facts that override this skill's defaults, such as the `git remote -v` result and ports already taken. Re-read the facts block after every context compaction, before you act on a default. For each subagent you spawn, record its agent id, role, ticket, branch, worktree path, state, start time, and **stuck-after** time: how long a working subagent in that role takes, judged from past runs. Update its state when the subagent reports. Record each change any agent makes to a live system, such as a production project, account, or scheduled task.

  Keep the agents and the merges in these two tables:

  ```
  ## Agents

  | Seq | Agent id | Role | Ticket | Branch | Worktree | State | Started | Stuck after |
  |---|---|---|---|---|---|---|---|---|

  ## Merges

  | Ticket | Branch | Kind | Sha | Suite |
  |---|---|---|---|---|
  ```

  Change the rows only with `node <this skill's directory>/scripts/run-log.mjs <run-log.md> add-agent|set-state|add-merge <args>`. To print each command's arguments, run the script with no arguments. When a hand edit misses its row, the row stays as it was and nothing reports the miss. The script exits non-zero and leaves the file as it was when the table is missing, when `set-state` names an agent id that is not in the table, or when `add-agent` names one that is already there.
- When a subagent shows nothing new past its stuck-after time, check its worktree with `git log` and `git status`. If neither shows new work, stop the subagent, record the stop in the run log, and start a fresh subagent on the same ticket.
- Before you spawn a subagent, save its brief to `.scratch/<spec-slug>/briefs/<seq>-<role>.md`, where `<seq>` counts the subagents spawned in this run, so a restarted subagent gets files of its own. When its report arrives, save the report to `.scratch/<spec-slug>/reports/<seq>-<role>.md`.
- In a fresh session, resume from the run log, the briefs, the reports, and the integration branch, rather than from memory or the old transcript.
- When the harness attaches a security warning to a subagent's result, read that subagent's transcript (`<session-id>/subagents/agent-<id>.jsonl`) for the flagged action before you clear the warning. The diff shows only what survived, not what the subagent fetched or ran. Tell the user what you found.

## In a hub

When the repo has `docs/agents/workspace.md`, the repo is a hub, and its code lives in the code repos that the workspace doc lists. Read the workspace doc before step 1. The steps below then change in these ways:

- **One integration branch per code repo.** For each code repo that a ticket's `Repo:` line names, create an integration branch in a worktree of that repo, made the way the workspace doc says. That worktree is the **integration worktree**. Use it in place of the main checkout in every step that merges, runs the full suite, or pushes. The run log, the notes, the tracker, and `CODING_STANDARDS.md` stay in the hub's main checkout. Record each repo's `git remote -v`, integration branch, and integration worktree in the facts block.
- **Make ticket worktrees yourself.** `isolation: "worktree"` would branch the hub, not the code repo. For each ticket, create the ticket branch from its code repo's integration branch tip, in a new worktree of that repo. Spawn the implementer with no isolation, and put the worktree's path in its brief. Replace the brief's first bullet with: work only in that worktree. In step 3, add `.worktrees/` to the hub's `.gitignore`.
- **Clean up from the integration worktree.** Run step 6's cleanup script with the integration worktree as the working directory, so `git branch -d` checks the merge against the integration branch.
- **One PR per code repo.** Open each draft PR where the workspace doc says. In each PR body, link the PRs in the other code repos.
- **Verify across repos.** The `verify-<app>` skill lives in the hub: step 6 creates it there and commits it to the hub. In step 9, the verifier serves each repo's integration branch tip through that skill. It also runs Synchronize on the feature map of each repo the build touched, from the folder the workspace doc names, with `--source <integration worktree>`.
- **Hub skills.** Every `.claude/skills/` path in this skill and in each brief means the hub's `.claude/skills/`. Give subagents its absolute path.
- **Report per repo.** In step 10, report each repo's integration branch and PR.
- **Code in the hub itself.** When a ticket's `Repo:` line names the hub, create the hub's integration branch in a worktree of the hub too, never in the hub's main checkout. When the hub's main checkout runs a live service, a merge into the main checkout's branch deploys that service. Merge into that branch only when the user asks.

## Steps

1. Read the spec and tickets to understand the task graph.

2. **Explore first.** Spawn an **exploration subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` to conduct any exploration required by the tickets - relevant codebase files or external documentation. Tell it to save its exploration notes in `.scratch/<spec-slug>/notes/` in the main checkout. Give every later subagent the absolute path to that folder. Tell it to compare each ticket's checklist against the research notes and to report every pattern in the research notes that no ticket covers. Record those uncovered patterns in the run log, each with one owner: a named ticket brief, the step 9 verifier, or "deferred: <reason>". Tell it also to copy the spec's cross-cutting rules (testing, naming, file layout) into the repo's `CODING_STANDARDS.md`, and to create the file if it is missing. People read that file, so tell it to call the Skill tool with `pmatt-stack:pmatt-rules` before it writes there, and with `pmatt-stack:writing-files` on the file before it commits. Every implementer then reads the rules and `code-review` enforces them, with no need to paste them into each brief. Tell it also to name each shared piece that two or more tickets need, such as a helper, a wrapper every route uses, or one error shape. Have it say which ticket should build each piece. Record each shared piece and its ticket in the run log. Start the first implementer only after the exploration subagent finishes.

3. Run `git remote -v` and record the result in the run log's facts block. Create the integration branch and push it. `isolation: "worktree"` puts each worktree inside the repo, under `.claude/worktrees/`. On the integration branch, add that folder to `.gitignore`, exclude it from every repo-wide lint, typecheck, and test glob, and commit. Do this before the first implementer starts, or the main checkout's check command sweeps up every worktree's files. If the issue tracker closes work through PRs, or the user asks for one, open a draft PR after the first merge in step 6 (a branch with no commits ahead of main can't open one), marked as closing the spec and tickets. Call the Skill tool with `pmatt-stack:pr` for the title and the body. Save the body to a file, and open the PR with `--draft` and `--body-file <file>`. The draft is the exception that `pr` allows for a build skill: step 10 marks the PR ready once the build passes. Before the first implementer starts, read each ticket's "Fails when" lines for what only the user can supply, such as a stored key, a signed-in browser, or an OS-level registration. Ask the user for every such item in one message.

4. **Build the shared pieces first.** When step 2 named shared pieces, add each piece to the brief of the ticket that step 2 chose for it. Start only those tickets, and start the rest of the frontier after they merge (the `foundational-thinking` principle). Parallel tickets that each build the same piece leave copies for the review to flag.

   Start a fresh **implementer subagent** for each frontier ticket, up to the cap, with the Agent tool, `subagent_type: "pmatt-stack:pmatt-agent"`, and `isolation: "worktree"`. The worktree branches from the default branch, so name both the integration branch and the ticket branch in the brief. Name the ticket branch `<integration>-<NN>-<slug>`: git cannot create `<integration>/<NN>` while a branch named `<integration>` exists. When parallel tickets share files, name in the brief the files this ticket must leave alone. Brief each implementer to:
   - check out a new branch `<ticket-branch>` from the integration branch tip before any work;
   - treat the main checkout's tracker and `.scratch/` files as read-only, and put ticket text in the report's `## Comments` instead. When a tool call is denied, stop and report the denial, and never redo the action through another tool;
   - read its ticket, the exploration notes, and only the spec sections the ticket names, not the whole spec;
   - before it writes logic, read the `model-in-data`, `laziness-protocol`, and `garden-within-the-diff` principles. In the commit message, for each of the three that changed a choice, name the principle and the choice;
   - call the Skill tool with `pmatt-stack:tdd` to build the ticket, at the seams the ticket or spec agrees on;
   - when it replaces or rewrites an existing test, observation, or check, fill the report's strength table: one row for each assertion the old version made, with its file and line, the new check that replaces it, and whether the new check is as strong. When it cannot keep an assertion, that row says why. Under the table, show the red-first run of each new check: what it broke to make the check fail, and the failure the check reported;
   - run only its ticket's test files while it builds;
   - treat a skipped test as a failure to report, not a pass: the worktree lacks gitignored fixtures, credentials, and `.env` files;
   - leave to the parent every criterion that only the running app can show, including a criterion that asks for a `verify-<app>` skill, and list each one under `## Comments`. Build and test without launching the app, because parallel worktrees that each launch it would compete for the same ports;
   - start each test run that may take over a minute in the background, and wait for the completion notice;
   - before it commits, call the Skill tool with `pmatt-stack:no-comments` and follow the rest of the Before commit row in `pmatt-rules`;
   - commit, then merge the integration branch tip into its branch, then run the full suite once;
   - follow the `formal-*` row in `pmatt-rules` for each `formal-*` skill in `.claude/skills/` whose coverage record names a file that `git diff --name-only <integration branch tip>` lists. List each check's outcome under `## Comments`: in sync, updated, bug fixed, or blocked;
   - for the first ticket that sets up the project's check command, also run the full suite once from a fresh clone (clone to a temp folder outside the repo, install with the lockfile frozen, run the check command, delete the folder), and report that result. A reused worktree carries build output that can hide a script-ordering bug;
   - report and stop once its ticket is committed, with this report:

     ```
     Ticket: <path or reference>
     Branch: <ticket-branch>
     Worktree: <absolute path>
     Result: done | blocked
     Full suite: <pass, or the failing tests>

     ## Strength table
     <only when it replaced a test, observation, or check>

     ## Comments
     <the note for the ticket: what was built, deviations from the ticket, follow-ups>
     ```

5. **Review each ticket before it merges.** When an implementer reports `done`, call the Skill tool with `pmatt-stack:code-review` on its branch, with the integration branch tip as the fixed point, and give the review the path of the implementer's report. Run the review's git commands in the ticket's worktree (`git -C <worktree>`), so `HEAD` is the ticket branch. Give the ticket path, the branch, the worktree path, and the findings to a fresh **fixer subagent**, with `subagent_type: "pmatt-stack:pmatt-agent"` and no worktree isolation, working in that worktree. A fresh agent starts with a small context, while the implementer's context has grown large. The review sorts each finding into one of the five kinds in the `garden-within-the-diff` principle: blocking, garden, spec bug, spec gap, or follow-up. When the review has no blocking or garden finding, skip the fixer, and give the review's spec-bug, spec-gap, and follow-up findings to the ticking subagent in step 7. Brief the fixer to read `garden-within-the-diff`, to fix every blocking finding on that branch, and to make each garden finding it takes in its own `Tidy: <what>` commit. A garden finding the fixer leaves is not filed, so this fix round is the ticket's only chance to make it. Have it leave the commit that holds the failing-first test unchanged, and run the ticket's test files while it fixes. Have it list each spec-bug, spec-gap, and follow-up finding under `## Comments`, unfixed and with its kind, for the ticking subagent to file. Give it the implementer's read-only rule and the same list of files to leave alone. A finding that needs one of those files goes under `## Comments`, unfixed. Then have it merge the integration branch tip again if the tip moved. If that merge conflicts, it runs `git merge --abort` and reports `blocked`, so the conflict reaches the merger subagent in step 6. Otherwise it runs the full suite once, commits, and reports in the implementer's format. Tell it to list each finding it disputes under `## Comments`, with its reason.

   **Stop rule:** each ticket gets one review and one fix pass. Do not review the fixer's work again. Carry the findings the fixer could not fix or disputed into the final report. When a disputed finding's fix would need a spec change, put it to the user before the ticket merges. When a finding cites a documented standard, decide whether the finding stands. Record that decision in `CODING_STANDARDS.md` when you merge the ticket, so later implementers and reviewers inherit it. When an implementer or fixer reports `blocked`, record the blocker, leave the ticket open, and keep working the rest of the frontier.

   **Turn a repeated breach into a check.** When the reviews of two tickets in this build cite the same written rule in a blocking finding, and a check can decide that rule, add the check before the next fan-out (the `encode-lessons-in-structure` principle). Prefer a rule in a linter the repo already runs, then a test, then a script. Add the check to the repo's check command. When the repo has no check command, create one. A rule that needs judgment, such as which text a type style suits, stays with the reviewer. Spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"` and no worktree isolation, working in the main checkout on the integration branch tip. Brief it to add the check and, in the same commit, fix every place in the repo that already breaks the rule, then run the full suite once. A check that lands red fails every later implementer's suite on code that implementer did not write. Record each check in the run log.

6. **Merge it yourself.** On the integration branch in the main checkout, run `git merge --ff-only <ticket-branch>`. If that fails, run `git merge --no-ff <ticket-branch>`.
   - After a fast-forward, skip the tests, because a fast-forward lands the tree the fixer, or the implementer when step 5 skipped the fixer, tested. Skip them only after the first ticket's fresh-clone run has passed. Until then, run the full suite.
   - After a `--no-ff` merge, run the full suite once.
   - When `git merge --no-ff` stops on a conflict, spawn a **merger subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` and no worktree isolation, working in the main checkout. Brief it to:
     - read the tickets on both sides of each conflict;
     - resolve each conflict so both sides keep their tested behaviour;
     - if the two intents cannot both hold, run `git merge --abort` and report `blocked`;
     - run the full suite once, then commit the merge;
     - report each file it resolved, how it resolved the file, and the suite result.

     When the merger runs the suite, skip your own run.

   Then push the integration branch. From the main checkout, clean up the ticket's worktree with `node <this skill's directory>/scripts/cleanup-worktree.mjs <worktree> <ticket-branch>`. The script refuses to touch a worktree with uncommitted work. Otherwise it unlocks the worktree, deletes the folder, prunes, and deletes the ticket branch and the harness's `worktree-agent-<id>` branch. When it exits non-zero, report its output and leave the worktree as it is. Remove a worktree only with this script, never with `git worktree remove`. On Windows, `git worktree remove` follows `node_modules` junctions and deletes the files they point to.

   **Create the verification skill when the app first starts.** After a merge, if the integration branch has no `.claude/skills/verify-*/` skill, check whether the app now starts there with the repo's own dev command. Once it does, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"` and no worktree isolation, working in the main checkout. Brief it to call the Skill tool with `pmatt-stack:create-verification-skill`, to write no lines that date the build (such as "as of <commit>" or "not built yet"), to commit the generated skill to the integration branch, and to report the skill's path and its proof-run result. Then push. Do this once per surface, after the first merge that makes the app start, and record the skill's path in the run log. When the work has no surface a user drives, skip creating the skill.

7. **Tick the ticket through a subagent.** When the fixer reports, when step 5 skips the fixer, or when an implementer reports `blocked`, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`, `model: "sonnet"`, and no worktree isolation. Give it the ticket path and every report the ticket has so far. Have it tick only the boxes the last report shows finished, because the review may have overturned the implementer's claims. Have it leave unticked each criterion that only the running app can show, and paste each report's `## Comments` note into the ticket the way the issue tracker doc says. Give it the path of `garden-within-the-diff.md`. Have it file each spec-bug, spec-gap, and follow-up finding in the place and with the label that `garden-within-the-diff` gives that kind, the way the issue tracker doc says. Have it link each new ticket or backlog item in the comment. When a finding is about a shape that two tickets of this spec duplicate, have it list the finding in its report in place of filing a follow-up. Record each such finding in the run log for the consolidation pass in step 9.

8. If the merge changed the **frontier** of available tickets, kick off more **implementer subagents** on the new tickets, up to the cap. A spec-bug ticket labelled `ready-for-agent` joins the frontier like any ticket of the spec. Never build a ticket labelled `needs-info` or `ready-for-human`, and never build a backlog item. List each such ticket and backlog item in the step 10 report for the user.

9. **Consolidate, then verify the whole build in the running app.** Once every ticket is merged or blocked, if the run log lists a duplicate shape, spawn one **consolidation subagent** with `subagent_type: "pmatt-stack:pmatt-agent"` and no worktree isolation, working in the main checkout on the integration branch tip. Give it the run log's list and the diff from the default branch to the integration branch tip. Brief it to read the `redesign-from-first-principles` and `outcome-oriented-execution` principles, and to fold each duplicate shape into one: move every caller to the one copy and delete the others in the same commit. Each fold changes no behaviour and goes in its own `Tidy: <what>` commit. Have it run the full suite once, then report each fold it made and each duplicate it left, with the reason it left that duplicate. List each duplicate it left in the step 10 report, and file no ticket for it. When the run log lists no duplicate shape, skip the consolidation subagent.

   When the work has no surface a user drives and the repo has no `.feature-map/`, run the consolidation pass and skip the verification. When the work has no surface a user drives and the repo has a `.feature-map/`, brief the verifier with only the Synchronize bullet below, and skip the rest of the verification. Once every ticket is merged or blocked, spawn one **verifier subagent** with `subagent_type: "pmatt-stack:pmatt-agent"`, `model: "sonnet"`, and no worktree isolation, working in the main checkout on the integration branch tip. The verifier did not write the code, so it checks the build without the author's assumptions. Brief it to:
   - read the `verify-<app>` skill and the spec;
   - call the Skill tool with `pmatt-stack:pmatt-rules`, then refresh or remove any line in the skill that dates the build. People read the skill, so call the Skill tool with `pmatt-stack:writing-files` on the skill before committing;
   - set `FMAP_WORK=.scratch/<spec-slug>/verify/`, so every run folder lands there;
   - when the repo has a `.feature-map/`, check out the integration branch tip and synchronize the map as the feature-map row in `pmatt-rules` says, before any other map work;
   - call the Skill tool with `feature-map` if the previous bullet did not, and run its Explore mode scoped to the features the spec added, with `--runtime "verify-<app> skill"`. For each user-facing feature the spec added, write an action on the `verify-<app>` harness, accept it with `fmap action accept`, and import the good input run. Turn each record that the spec left as `proposed` into `active` once its evidence holds;
   - run every action in the map with `fmap action run`, and import each run with `fmap import`, so the runs check the old features for regressions too. Import a failed run only when the product caused the failure, not when the environment did;
   - for each unticked criterion that only the running app can show, use the imported run of the action whose `outcome` the criterion names. When no action has that `outcome`, drive the criterion through the `verify-<app>` skill;
   - skip each ticket's **Needs** lines and report neither `PASS` nor `FAIL` for them, because they are claims only the full system can prove;
   - run `fmap validate` until it reports no errors, then run `fmap views` and commit the map's changes;
   - report one verdict for each feature and criterion, with the run folder or evidence path:
     - `PASS`: an imported run passed, or the verifier exercised it and it held;
     - `COVERED-BY-TESTS`: the verifier did not exercise it, and a named test result is the only evidence;
     - `NOT RUN`: nothing exercised it;
     - `FAIL`: it failed. A failure seen once and not reproduced is `FAIL (unreproduced)`, never a note.

   Push the integration branch. Spawn a fresh ticking subagent as in step 7, with the verifier's report, to tick each `PASS` criterion and each `COVERED-BY-TESTS` criterion whose named test passed. Leave `NOT RUN` criteria unticked and list them in the final report. When a criterion fails, leave its ticket open and relabel the ticket `ready-for-human`. When no `verify-<app>` skill exists, do the same for each ticket with a criterion that only the running app can show.

10. If a draft PR exists and no merged ticket failed step 9, mark the PR ready for review. If any ticket failed step 9, leave the PR as a draft. If no draft PR exists, resolve each merged ticket whose criteria are all ticked, the way the issue tracker closes work. Then report the integration branch, the tickets merged, each blocked ticket with its blocker, each finding the fixers left open, each duplicate the consolidation pass left, each uncovered pattern from step 2 with its owner and whether that owner covered it, each `FAIL` from step 9 with its evidence path, each formal check an implementer reported as blocked, each Synchronize obstacle from step 9 as "Map not synchronized: <obstacle>", each **Needs** line from every ticket as "Not checked here: <claim>. Needs <place>.", and each change to a live system that the run log records, as "Live system touched: <system>: <what changed>". Needs lines never block a ticket or the PR. When the PR is ready, tell the user that on request the `pmatt-mode` babysit playbook gets it to merge-ready and the shipping playbook lands it. Tell the user that `/pmatt-stack:maintain-verification-skill` keeps the harness and the feature map in line with later changes, and that `.feature-map/views/` holds the pages a stakeholder reads.
