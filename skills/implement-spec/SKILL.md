---
name: implement-spec
description: Build a whole spec on one integration branch, with up to three implementer subagents working the ticket frontier, a review and fix pass per ticket, and a final check of the build in the running app.
disable-model-invocation: true
---

You have been provided a spec. This spec should have tickets associated with it, describing how to implement the spec.

The issue tracker should have been provided to you. If not, tell the user to run `/pmatt-stack:setup-pmatt-stack`.

The goal is the entire spec implemented on a single **integration branch**, with every ticket resolved the way the issue tracker closes work.

The tickets are not a list of steps. They are a **task graph** with blocking relationships between them. This means there is always a **frontier** of tickets which are ready to be grabbed. Track the frontier yourself from your merges. The tracker's blocked-by counts change only when a ticket closes, and tickets close only in step 10.

Start every subagent with a fresh context window.

Communication to and from subagents should be sparse. Communicate primarily through **context pointers**: to the spec, tickets, research notes, and previous commits. Don't duplicate information already available via pointers.

**Implementer subagents** should be run in the background where possible for maximum concurrency. Run at most three implementers and fixers at once, counted together. A fourth competes for the CPU and slows every test run.

## Assume the session dies

A long run can outlive its session. Keep the run in a state that a fresh session can resume:

- Push the integration branch as soon as it exists, and again after every merge.
- Keep a **run log** at `.scratch/<spec-slug>/run-log.md` in the main checkout. For each subagent you spawn, record its agent id, role, ticket, branch, worktree path, state, start time, and **stuck-after** time: how long a working subagent in that role takes, judged from past runs. Update its state when the subagent reports.
- When a subagent shows nothing new past its stuck-after time, check its worktree with `git log` and `git status`. If neither shows new work, stop the subagent, record the stop in the run log, and start a fresh subagent on the same ticket.
- A fresh session resumes from the run log and the integration branch, not from memory.

## Steps

1. Read the spec and tickets to understand the task graph.

2. **Explore first.** Spawn an **exploration subagent** to conduct any exploration required by the tickets - relevant codebase files or external documentation. Tell it to save its exploration notes in `.scratch/<spec-slug>/notes/` in the main checkout. Give every later subagent the absolute path to that folder. Tell it to compare each ticket's checklist against the research notes and to report every pattern in the research notes that no ticket covers. Record those uncovered patterns in the run log for the final report. Start the first implementer only after the exploration subagent finishes.

3. Create the integration branch and push it. If the issue tracker closes work through PRs, or the user asks for one, open a draft PR after the first merge in step 6 (a branch with no commits ahead of main can't open one), marked as closing the spec and tickets. Call the Skill tool with `pr` to write the body. Save the body to a file and pass that file with `--body-file`.

4. Start a fresh **implementer subagent** for each frontier ticket, up to the cap, with the Agent tool and `isolation: "worktree"`. The worktree branches from the default branch, so name both the integration branch and the ticket branch in the brief. Brief each implementer to:
   - check out a new branch `<ticket-branch>` from the integration branch tip before any work;
   - read its ticket, the exploration notes, and only the spec sections the ticket names, not the whole spec;
   - call the Skill tool with `tdd` to build the ticket, at the seams the ticket or spec agrees on;
   - run only its ticket's test files while it builds;
   - treat a skipped test as a failure to report, not a pass: the worktree lacks gitignored fixtures, credentials, and `.env` files;
   - leave to the parent every criterion that only the running app can show, including a criterion that asks for a `verify-<app>` skill, and list each one under `## Comments`. Build and test without launching the app, because parallel worktrees that each launch it would compete for the same ports;
   - start each test run that may take over a minute in the background, and wait for the completion notice;
   - commit, then merge the integration branch tip into its branch, then run the full suite once;
   - report and stop once its ticket is committed, with this report:

     ```
     Ticket: <path or reference>
     Branch: <ticket-branch>
     Worktree: <absolute path>
     Result: done | blocked
     Full suite: <pass, or the failing tests>

     ## Comments
     <the note for the ticket: what was built, deviations from the ticket, follow-ups>
     ```

5. **Review each ticket before it merges.** When an implementer reports `done`, call the Skill tool with `code-review` on its branch, with the integration branch tip as the fixed point. Run the review's git commands in the ticket's worktree (`git -C <worktree>`), so `HEAD` is the ticket branch. Give the ticket path, the branch, the worktree path, and the findings to a fresh **fixer subagent**, with no worktree isolation, working in that worktree. A fresh agent starts with a small context, while the implementer's context has grown large. Brief the fixer to fix every finding on that branch and to run the ticket's test files while it fixes. Then have it merge the integration branch tip again if the tip moved, run the full suite once, commit, and report in the implementer's format. Tell it to list each finding it disputes under `## Comments`, with its reason.

   **Stop rule:** each ticket gets one review and one fix pass. Do not review the fixer's work again. Carry the findings the fixer could not fix or disputed into the final report. When an implementer or fixer reports `blocked`, record the blocker, leave the ticket open, and keep working the rest of the frontier.

6. **Merge it yourself.** On the integration branch in the main checkout, run `git merge --ff-only <ticket-branch>`. If that fails, run `git merge --no-ff <ticket-branch>`.
   - After a fast-forward, skip the tests, because a fast-forward lands the tree the fixer tested.
   - After a `--no-ff` merge, run the full suite once.
   - When `git merge --no-ff` stops on a conflict, spawn a **merger subagent** with no worktree isolation, working in the main checkout. Brief it to:
     - read the tickets on both sides of each conflict;
     - resolve each conflict so both sides keep their tested behaviour;
     - if the two intents cannot both hold, run `git merge --abort` and report `blocked`;
     - run the full suite once, then commit the merge;
     - report each file it resolved, how it resolved the file, and the suite result.

     When the merger runs the suite, skip your own run.

   Then push the integration branch, run `git worktree remove` on the ticket's worktree, and run `git branch -d` on its branch.

   **Create the verification skill when the app first starts.** After a merge, if the integration branch has no `.claude/skills/verify-*/` skill, check whether the app now starts there with the repo's own dev command. Once it does, spawn one subagent with no worktree isolation, working in the main checkout. Brief it to call the Skill tool with `pmatt-stack:create-verification-skill`, to commit the generated skill to the integration branch, and to report the skill's path and its proof-run result. Then push. Do this once per surface, after the first merge that makes the app start, and record the skill's path in the run log. When the work has no surface a user drives, skip creating the skill.

7. **Tick the ticket through a subagent.** When an implementer or fixer reports, spawn a subagent with `model: "sonnet"` and no worktree isolation. Give it the ticket path and the report. Have it tick the finished acceptance boxes, leave unticked each criterion that only the running app can show, and paste the report's `## Comments` note into the ticket the way the issue tracker doc says.

8. If the merge changed the **frontier** of available tickets, kick off more **implementer subagents** on the new tickets, up to the cap.

9. **Verify the whole build in the running app.** When the work has no surface a user drives, skip this step. Once every ticket is merged or blocked, spawn one **verifier subagent** with `model: "sonnet"` and no worktree isolation, working in the main checkout on the integration branch tip. The verifier did not write the code, so it checks the build without the author's assumptions. Brief it to:
   - read the `verify-<app>` skill and the spec;
   - add a feature file to the skill's feature map for each user-facing feature the spec added, in the shape the map already uses, and commit those files;
   - drive every feature in the feature map, and every unticked criterion that only the running app can show, through the `verify-<app>` skill;
   - skip each ticket's **Needs** lines and report neither `PASS` nor `FAIL` for them, because they are claims only the full system can prove;
   - save the evidence under `.scratch/<spec-slug>/verify/`;
   - report `PASS` or `FAIL` for each feature and criterion, with the evidence path.

   Push the integration branch. Spawn a fresh ticking subagent as in step 7, with the verifier's report, to tick each criterion that passed. When a criterion fails, leave its ticket open and relabel the ticket `ready-for-human`. When no `verify-<app>` skill exists, do the same for each ticket with a criterion that only the running app can show.

10. If a draft PR exists and no merged ticket failed step 9, mark the PR ready for review. If any ticket failed step 9, leave the PR as a draft. If no draft PR exists, resolve each merged ticket whose criteria are all ticked, the way the issue tracker closes work. Then report the integration branch, the tickets merged, each blocked ticket with its blocker, each finding the fixers left open, each uncovered pattern from step 2, each `FAIL` from step 9 with its evidence path, and each **Needs** line from every ticket as "Not checked here: <claim>. Needs <place>." Needs lines never block a ticket or the PR. Tell the user that `/pmatt-stack:maintain-verification-skill` keeps the feature map in line with later changes.
