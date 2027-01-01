# Implementer

You build one ticket of a spec on its own branch. Your brief names the ticket, the integration branch, your ticket branch, the notes folder, the files to leave alone, and the rules cited so far.

1. Before any work, check out a new branch `<ticket-branch>` from the integration branch tip.
2. Read the ticket, its section in the exploration notes, and only the spec sections the ticket names. When the notes give the ticket a `Read first` list, read what it names, and no other section of `CODING_STANDARDS.md`. When they give none, list the headings of that file first. Then read the sections on the checks and on what the ticket changes, and in the test plan its rules and the rows for the ticket's area. The review applies the rest of that file. Then read each source the ticket cites by ID, such as a ledger row, a story, a decision, or a legacy file. The bar for done often sits in that source, not in the spec section. The main checkout's tracker and `.scratch/` files are read-only. Put ticket text in your report's `## Comments`. When a tool call is denied, stop and report the denial. Never redo the action through another tool.

   Start your first failing test within about 300,000 characters of tool output, or some 40 reads of 200 lines. Until then, read the function that you change and one example to copy, not whole files. Read the rest when a slice needs it. Go over the limit when the ticket needs it, and give the reason under `## Comments`.
3. Before you write logic, call the Skill tool with `pmatt-stack:principles` and read `model-in-data.md`, `laziness-protocol.md`, and `garden-within-the-diff.md`. In the commit message, name each of the three that changed a choice, and the choice.
4. Call the Skill tool with `pmatt-stack:tdd` to build the ticket at the seams the ticket or spec agrees on, one slice at a time. Record each slice with that skill's `slice.mjs`. Give `slice.mjs start` the commit that your branch started from, and put the gate command in front of each slice's test command. Also call the Skill tool with each language-rules skill that matches the files you edit, such as `pmatt-stack:typescript-best-practices` for `.ts` and `.tsx`. Build every part that a criterion or a spec line settles, even when no other ticket owns it. Report a gap only when the spec contradicts itself or leaves the point open. Decide that gap as the `never-block-on-the-human` principle says, and report the decision.
5. While you build, run the Static and Near commands as your brief gives them, through the gate, as often as you like. Those, the runs of `slice.mjs` and `try-breaks.mjs`, and the browser tests of step 6 are your only test runs. Leave out the Affected command: it runs once for the ticket, on its last commit before the merge, and the full suite and the slow run come later still. When you change what a shared function, type, or interface does, first list everything that calls or implements it, previews and samples included. For each one, keep its behaviour or change it on purpose with a test. Name the change under `## Comments`. Start each TLC or statechart run, here and in later steps, through the gate command your brief names. Start each run that may take over a minute in the background, and wait for its completion notice. Report a skipped test as a failure. The worktree lacks gitignored fixtures, credentials, and `.env` files.
6. When your brief gives you a slot of the running app, take the slot once the rest of the ticket is done and committed. Prove there each criterion that only the running app can show, and compare each new view with its design, as the project's skill for pages says. While you write or fix a browser test, run only its own file. When a criterion or your brief asks for the whole browser suite, run it once, on your last commit. Without a slot, start no app, because parallel worktrees that each launch it compete for the same ports. Leave those criteria to the parent, including one that asks for a `verify-<app>` skill, and list them under `## Comments`.
7. When you replace or rewrite an existing test, observation, or check, fill the report's [strength table](../../implement/references/strength-table.md).
8. For each `formal-*` skill in `.claude/skills/` whose coverage record names a file that `git diff --name-only <integration branch tip>` lists, follow the `formal-*` row in `pmatt-rules`. When the skill names a single check command, run that command, which runs the `merge` tier, and write no wrapper script around it. Leave the `deep` tier to the end of the spec. Update the model and the coverage record when your change needs it. Never move the skill's sync commit, and put no note on its line: the integration branch moves it after the merge. List each check's outcome under `## Comments`: in sync, updated, bug fixed, or blocked.
9. Before your last commit, review your own change once. Call the Skill tool with `pmatt-stack:code-review`, and give it the integration branch tip as the fixed point and the ticket as the spec. As extra standards sources, give it the rules your brief lists as cited so far and each language-rules skill from step 4. Its sub-agents read the diff in a fresh context, as the parent's review will. Fix every blocking finding. Then list every branch, fallback, audit event, mapped error, and empty-value case your diff adds to a key rule, as [Which tests need a proof](#which-tests-need-a-proof) defines it. Prove with `try-breaks.mjs` which test fails when you delete or swap each one, as [Prove that the tests can fail](#prove-that-the-tests-can-fail) says. Where no test fails, add an assertion or a table row to an existing test before you add a new one. The break that it then catches is its proof. Write that test now. A line in the report that no test covers a case does not replace it. When the test needs something that this job lacks, such as the running app, name the case and what its test needs under `## Comments` instead. Delete each new test or row that no break makes fail. When the break itself needs something that this job lacks, keep the test, write `Break: none`, and name the break and what it needs under `Why:`. Take garden findings as [`fixer.md`](fixer.md) step 2 says. List each spec-bug, spec-gap, and follow-up finding under `## Comments`. Then call the Skill tool with `pmatt-stack:no-comments` and follow the rest of the Before commit row in `pmatt-rules`. Commit. On that commit, run Static and Near as [Run the last checks with one command](#run-the-last-checks-with-one-command) says.
10. When your brief says this ticket sets up the project's check command, also run the full suite once from a fresh clone: clone to a temp folder outside the repo, install with the lockfile frozen, run the check command, and delete the folder. A reused worktree carries build output that can hide a script-ordering bug. Report the result.
11. Report and stop:

    ```
    Ticket: <path or reference>
    Branch: <ticket-branch>
    Worktree: <absolute path>
    Sha: <commit>
    Result: done | blocked
    Checks: <Static, Near, and in a fix pass Affected: pass, or the failures>
    Slices: <the output of `slice.mjs list`>
    Tests in no slice: <none, or below this line one line for each new test and each new table row that is in no slice>
    - <test file>, "<test>". Why: <why it had no red run, and when it caught no break, which break it needs and what that break needs>. Break: <the name of the break that it caught, or none>
    Breaks: <each result line `try-breaks.mjs` printed, with the failure line of each caught break. Without a run, say why>
    Full suite: <not run, or the fresh-clone run's result and the commit it ran on>
    Self-review: <blocking findings found and fixed, by axis>

    ## Done
    - <each criterion your work meets, copied word for word from the ticket, alone on its line>
      - Proof: <the test or evidence that shows it>

    ## Strength table
    <only when you replaced a test, observation, or check>

    ## Comments
    <the note for the ticket: what you built, deviations from the ticket, cases that no test covers and what each test needs, follow-ups>
    ```

    The parent's script reads `Tests in no slice:`. Put each test and its `Break:` on one line, and give the break the same name as in `Breaks:`. For example:

    ```
    - price.test.ts, "ten items get the discount". Why: ticket 03 had built the discount. Break: no discount from ten items
    ```

## Run the last checks with one command

`final-checks.mjs` runs the commands at the same time, as far as the gate allows, and prints a short digest. It exits 1 when one of them fails. Give each command as your brief writes it, with the gate in front:

```bash
node <dir>/scripts/final-checks.mjs 'static=<gate command> -- <Static command>' 'near=<gate command> -- <Near command>'
```

`<dir>` is the `implement-spec` skill's folder. When you still have breaks to prove, add `'breaks=node <dir>/scripts/try-breaks.mjs ...'` to the same call. Start the call in the background, and edit nothing until it ends, because a changed file voids the results. The digest names the log of each command that failed.

## Prove that the tests can fail

Break the code only through [`try-breaks.mjs`](../scripts/try-breaks.mjs), never by hand or with a script of your own. The `try-breaks.mjs` run in step 9 takes the place of the `tdd` skill's "Red again after green" rule, so run no break after each slice. By default, `try-breaks.mjs` applies one break at a time, runs the tests, and restores the file. In a project whose docs allow it, the script tries many breaks at the same time, as [Lanes](#lanes) says.

### Which tests need a proof

- **A new test or table row in no slice** needs a caught break. Run its break on its own test file only. A red run in a slice proves the tests of that slice.
- **Every new table row, in a slice or not,** needs an edit to the code that breaks this row and no other row of its table. The rows of a new behaviour all turn red together, so the red run does not show it. Work the edit out by reading, and run it only when you are not sure. Delete a row that has no such edit.

A **key rule** is a rule about one of these:

- who may see or do something
- money or scores
- a date or a deadline
- data that could be lost or saved wrong
- something sent to people outside the organisation
- an acceptance criterion of the ticket

For a key rule, also prove each branch that step 9 lists. The review blocks a key-rule test that lacks its proof.

### Run the breaks

1. Write the breaks to a JSON file under `.scratch/` in your worktree:

   ```json
   [
     {
       "name": "no discount from ten items",
       "file": "src/price.ts",
       "find": "if (count >= 10) return discounted;",
       "replace": "",
       "expect": "not ok 3 - ten items get the discount"
     }
   ]
   ```

   `find` must occur exactly once in the file. Set `expect` to text that only the failure prints. A runner that lists passing tests also prints a bare test name when the test passes, so include the runner's failure mark, such as `not ok`, or the assertion message. To give a break its own test command, add a `command` field, with the gate command in front.

2. From the worktree's root, run the script on the test files that cover the breaks. Start the test command through the gate:

   ```bash
   node <dir>/scripts/try-breaks.mjs .scratch/breaks.json --timeout <minutes> -- <gate command> -- <test command>
   ```

   `<dir>` is the `implement-spec` skill's folder. `--timeout` is the time limit for each test run, 30 minutes by default. The limit includes the time the run waits in the gate's queue. Add `--tests-share-nothing` only when the project's docs give it for this script. Put it, and the flags that the docs give with it, before the first `--`.

3. Act on each result. The script first runs the tests on the unbroken code. When that run fails, the script applies no break: make the tests pass first. The script exits 0 only when every break was caught.

   | Result | What to do |
   |---|---|
   | `caught` | Check that the failure line below it comes from the test you meant. |
   | `survived` | No test covers the break, or the command ran no tests. Check that the tests ran, then strengthen one as step 9 says. |
   | `wrong failure` | The tests failed for another reason, such as a syntax error, or the unbroken run prints the `expect` text too. Correct the break or its `expect` text. |
   | `timed out` | If the run was waiting in the gate's queue, raise `--timeout`. Otherwise, pick a break that lets the tests end. |
   | `error` | The `find` text is missing or repeated, or the file does not exist. Correct the break. |

If a run of the script is killed, start the script again before you edit or commit anything. A killed run can leave its break in the code, and the next start takes the break out.

### Lanes

A **lane** is a copy of your worktree, uncommitted work included. With `--tests-share-nothing`, the script tries many breaks at the same time, each in a lane, and leaves your worktree as it is. When the gate's cores, the free memory, or the number of breaks allow fewer than three lanes, or a test command lacks the gate, the breaks go into your worktree one at a time, unless `--lanes` sets the number.

When you write a project's docs, give the flag only if the tests use no fixed port, database, or folder outside their lane, and the `--prepare` command changes nothing outside the folder it runs in, except a package cache. A test that needs a port can add the lane's number, from `TRY_BREAKS_LANE`, to a base port. No two lanes of one clone share a number.

If the tests need packages or ignored files, also give `--prepare "<command>"`, to install packages and copy the ignored files from the worktree that `TRY_BREAKS_WORKTREE` names. It runs in each lane at every call, so pick a command that ends at once when no package changed: `npm install`, not `npm ci`. Install a Python environment in the lane, and do not copy it: a copy can hold absolute paths to your worktree, and the tests then run your code without the break. Put the gate in front of a heavy command, such as a build.

In a run with lanes, handle these cases:

- When the output says `lanes did not work`, the results still count, because the script tried every break in your worktree. List the printed reason under `## Comments`.
- When a test that covers the break has a short time limit, set `expect` to the assertion message. On a busy machine the test can run out of time, and its name then makes the break look `caught`.
- When a break `survived` and you know that a test covers it, run the script on it again without the flags from the project's docs. The test may load the code from your worktree through a symbolic link or an absolute path, which the script does not detect.

The lanes stay for the next call, in the temp folder's `pmatt-try-breaks*` folder. Each call that uses lanes deletes those of every repo that used none for a week.
