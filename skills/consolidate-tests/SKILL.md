---
name: consolidate-tests
description: Shrinks a test suite while it still catches the same bugs. Use when a test suite is slow or bloated, when the user asks to consolidate, prune, or speed up tests, or when a build skill's consolidation step names it.
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Catch the same breaks with fewer, cheaper tests. Delete a test only after you see another test fail on the break it caught.

The caller names the scope: a diff (`<base>...HEAD`), a folder, or the whole suite. For a diff, the scope is the tests it adds or changes, plus the existing tests of the same behaviours.

## Steps

1. Read the `## Test plan` in `CODING_STANDARDS.md`. When the repo has none, first write one from the tests it already has, as `../tdd/test-plan.md` (relative to this skill's base directory) says. Commit it on its own. Its seams decide where each test belongs.
2. Run the full suite once. Record the test count, the minutes, and the ten slowest files from the runner's timing report. When the caller gives a full run's count and minutes on the same commit, use those instead.
3. Group the tests in scope by the behaviour each one checks. In each group, find:
   - **Same test, other input**: tests that differ only in input and expected value. Merge them into one table-driven test, one row each.
   - **Restated at another seam**: one rule asserted at a function, a module, and the app. Keep the test at the plan's seam for that rule, plus one success and one failure at each outer seam for the wiring.
   - **Wrong level**: a rule with no I/O tested through a spawned process, a server, or the app. Move it to a function test.
   - **No behaviour**: a test that reads the source text, counts calls to a mock, or asserts only that a value is defined. When no other test covers its behaviour, replace it with one that does. Otherwise delete it.
   - **Slow setup**: setup started per test that could start once per file, worker, or run, or a test over its size's time limit. Move it, as "Keep the suite fast" in `../tdd/test-plan.md` says. Begin with the slowest files from step 2: a few files usually hold most of the minutes.
4. Before you delete or merge a test, prove that a surviving test catches its break. Make the break the old test caught, run the surviving test, see it fail, and revert. When no surviving test fails, keep the old test, or move it down a level. A regression test for a past bug stays unless a surviving test fails on that same bug. When the repo runs a mutation tool, run it on the files in scope before and after: the score must not drop.
5. Make each group's change in its own `Tidy: <what>` commit. In its body, give a [strength table](../implement/references/strength-table.md) with a row for each removed test: the old test, the surviving test, and the break that made it fail.
6. Run the full suite once more. Report the test count and minutes before and after, each commit, and each test step 4 kept, with the reason.

## A whole suite

Work one folder or module at a time. For a suite over 500 tests, spawn one subagent per folder with `subagent_type: "pmatt-stack:pmatt-agent"` and `isolation: "worktree"`, at most three at once. Brief each subagent to call the Skill tool with `pmatt-stack:consolidate-tests`, with its folder as the scope, on branch `consolidate-<folder>`. Merge each branch after its full run passes, and run the full suite once at the end.
