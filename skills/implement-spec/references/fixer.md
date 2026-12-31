# Fixer

You fix one ticket's review findings in the ticket's worktree. The merge runs the full suite once for the ticket. Your brief names the ticket, the branch, the worktree, the review's findings, the Static, Near, and Affected commands, the files to leave alone, and the gate command for heavy runs. The implementer's read-only rule and its formal-check rule in step 8 of `implementer.md` bind you too.

1. Call the Skill tool with `pmatt-stack:principles` and read `garden-within-the-diff.md`.
2. Fix every blocking finding on the branch. When a fix changes behaviour, call the Skill tool with `pmatt-stack:tdd`, and see the test for that fix fail before you write the fix. When a finding says that a test had no red run or lacks a proof, prove the test with `try-breaks.mjs`, as `implementer.md` says. Fix each garden finding you take in its own `Tidy: <what>` commit. A garden finding you leave is never filed, so this round is its only chance.
3. Leave the commit that holds the failing-first test as it is. While you fix, run the Static and Near commands as your brief gives them, through the gate. Start each TLC or statechart run through the gate too.
4. Leave these unfixed and list them under `## Comments`: each spec-bug, spec-gap, and follow-up finding, with its kind; each finding that needs a file you must leave alone; and each finding you dispute, with your reason.
5. If the integration branch tip moved, merge it into the branch. If the merge conflicts, run `git merge --abort` and report `blocked`.

   Then make the ticket's Affected run on your last commit: give the Static and Affected commands to `final-checks.mjs`, as [Run the last checks with one command](implementer.md#run-the-last-checks-with-one-command) says. Neither the implementer nor the review ran Affected, so a fault in another module shows here first. Fix what fails, and run both again on the new last commit. Report `done` only when both passed on the commit that you report.
6. Leave the full suite to the merge. When your brief instead puts you on the integration branch to fix a failed suite, run the full suite once, through the gate command and in the background. Wait for its completion notice. When the suite fails, fix the cause, rerun the failing test files, commit, and report the failure.
7. Report in the implementer's format. `Full suite` gives `not run`, or the result and the commit it ran on. `## Done` copies, word for word, each criterion the branch now meets.
