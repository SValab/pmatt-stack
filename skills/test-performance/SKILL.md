---
name: test-performance
description: "Guide to making a test suite or check command fast and steady, with measured results from past work. Use when the user asks to speed up or optimize tests, when a suite is slow or over its budget, when tests time out, fail only under load, or fill the temp folder, or before you raise a test timeout or worker count."
---

# Test performance

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Make the same checks finish sooner. Measure every speedup, and prove the cause of every failure on the way.

## Knowledge base

Find the symptom, then read the page before you change anything.

| Symptom | Page |
|---|---|
| Tests wait on a database, a container, or a job queue, or loading fixtures takes seconds | [databases.md](references/databases.md) |
| A test sits until its timeout, more often with more workers | [databases.md](references/databases.md), "Connections that hang" |
| Tests sleep, poll, or use a pretend clock (fake timers, a test clock), or such a test fails only now and then | [clocks.md](references/clocks.md) |
| Tests start git, node, a shell, or whole tools, copy a workspace, or fill the temp folder | [processes.md](references/processes.md) |
| One slow file ends the run, workers sit idle, or a check command runs its steps in turn | [runner.md](references/runner.md) |
| You are about to try an idea and want to know how it went before | [results.md](references/results.md) |

## Steps

When the task is only a test that fails now and then, do steps 4, 7, 8, and 9.

1. **Baseline.** Check that no other test run is going on the machine. Run the full suite with the runner's JSON report, and time the whole check command. Record wall time, passes, failures, and workers. When a higher worker count fails, take the baseline at the highest count that passes, and keep the failing run as evidence for step 4. Done when you have those numbers for each suite in scope, slow suites included.
2. **Find the limiter.** From the report, list the longest files, the files that end last, and the summed file time divided by the workers. Time one slow test alone and compare it with its time in the full run:
   - Much slower in the full run: the suite is short of CPU, or something shared is blocking. More workers will not help until you fix that.
   - Slow alone too, with the CPU idle: the test waits. Find what it waits for.
   - Slow alone too, with the CPU busy: the test does too much work, often by starting programs. Find which work.

   Done when you can name the wait, the process, or the file that costs most, with its seconds.
3. **Fix one cause at a time, cheapest first**: stop work nobody uses, do shared work once per run, shorten waits, then run independent work side by side. Time each change against the step before. Keep it only when it wins by more than the spread between runs. Commit each kept change on its own, and note each one you take back. Done when the suite meets the budget in the repo's test plan, or, with no budget, when no cause you can name would save more than a tenth of the run.
4. **Explain every failure.** Call the Skill tool with `pmatt-stack:diagnosing-bugs` for each test that fails, now and then or every time. A failure "only under load" is a race, a hang, or a shared limit until a log or a query shows which. Raise a timeout only when the evidence shows honest work that needs the time.
5. **Prune.** Call the Skill tool with `pmatt-stack:consolidate-tests`. A test goes only after a surviving test fails on its break.
6. **Tune the workers last.** Time two or three settings twice each on a quiet machine, because runs on one machine differ by 10% or more. Keep the smallest setting that no larger one clearly beats.
7. **Prove it holds.** Do all three:
   - Run each test file whose timing, clock, or concurrency you changed as eight copies at once, twice: `node <this skill's folder>/scripts/stress.mjs -- <command that runs the file>`. The script keeps a log per copy. Copies that start their own container load the machine far more than a normal run. The copies exaggerate load, so read each failure before you count it.
   - Run the full check command twice in a row on the final commit. Both pass.
   - Run each slow suite you changed once.
8. **Write it down.** Put the new timings, the budget, any rule that new tests must follow, and when each suite runs (each commit its own test files, the full suite once before a push or a PR) in the repo's test plan. Then add what you learned to the knowledge base, as "Add to this guide" says.
9. **Report.** Give before and after per suite, with the run count. List what was deleted and what still checks it, each check that became weaker, each idea you took back, and each product fault you found. File product faults as their own tickets.

## Hard limits

- Keep every test of access, sign-in, sessions, secrets, data isolation, and data loss, unless a surviving test at the same seam fails on the same break.
- Product code changes only for the temporary breaks of step 5, which you revert. A slow or racy product goes in a ticket, and the test keeps its assertion.
- Stop and remove only the containers and processes you started.

## Parallel helpers

Split pruning by folder, at most three helpers, each in its own worktree with two workers. Tell each helper to leave alone the runner config and any shared test support outside its folder. Helpers' timings are taken on a busy machine, so time the merged result yourself. Review each diff, above all changes to shared test support, because one mistake there can make many tests pass wrongly.

## Add to this guide

When a run teaches something this guide lacks, add it before you finish:

1. Put the lesson on the page its symptom points to, in general terms. Leave out project names, client names, and paths.
2. Add a row to [results.md](references/results.md) with the numbers. Rows for ideas that failed are worth as much as rows for ideas that worked.
3. When the lesson replaces an older one, edit the old one.

The source copy is `skills/test-performance/` in the pmatt-stack repo. The installed copy under `~/.claude/plugins/` is overwritten on update. When you cannot reach the source repo, put the lesson in your report.
