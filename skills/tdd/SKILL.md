---
name: tdd
description: Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", wants integration tests, or a bug fix needs a regression test.
---

# Test-Driven Development

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

TDD is the red → green loop. Consult every section on every cycle.

Read `GLOSSARY.md`, if it exists, so test names match the domain language, and respect the ADRs in the area you touch.

## When a test earns its place

Prefer no new test over a bad test. A bad test mostly tests mocks, pins implementation details, depends on timing or unrelated global state, needs expensive infrastructure for a small change, or would be deleted right after it proves the change. Config, glue, and plain wiring rarely earn a test of their own.

**One behavior, one test.** Before you write a test, search the existing tests for the behavior by its function, rule name, error type, and message. When a test already covers it, add a row to that test's table, or add nothing. Put the test at the seam the repo's test plan gives for its kind of behavior: the `## Test plan` in `CODING_STANDARDS.md`, or the defaults in [test-plan.md](test-plan.md) when the repo has none. An acceptance criterion needs no test of its own when an existing test or a `verify-<app>` run already shows it.

When the only test path needs a broad harness, brittle mocks, slow end-to-end setup, production-only state, or unrelated fixture churn, use the closest executable check instead, such as a reproduction script, browser automation, a log assertion, or a focused integration check. Run it before the change to show the failure and after to show the fix.

## What a good test is

A test is a claim about what users of the code can observe through its interface: return values, errors, state they can read back, and effects on outside systems. Private helpers, internal call order, and intermediate data are implementation. A good test reads like a specification ("user can checkout with valid cart").

Judge each test against two imagined edits:

- **Break the behavior** (a wrong value, a skipped or doubled effect). If the test still passes, it proves nothing. The usual causes are a loose assertion, an expected value computed by the code under test, an assertion on data the test built itself, and a starting state that already equals the expected end state.
- **Change the internals** and keep every observable result. If the test fails, it is pinned to the implementation.

Keep a test that catches the first edit and survives the second. Rewrite or delete the rest. Drive the code through its public interface with a concrete input. What an external service receives is behavior. A call to an internal helper is not. Pair "this never happens" with a case where it does happen.

**Exact assertions.** Compare the whole value with exact or deep equality, not a truthy, defined, non-empty, or length check. Check the order when the test name promises one. A `rejects` or `throws` assertion matches the error type that callers branch on, not the message, unless a person reads that message in a comment, a log, or a status. A bare `rejects` passes on a fixture crash too.

**A database write** is behavior when another service, a report, or a downstream job reads the row. When only the module under test reads it, read it back through the module's interface.

See [tests.md](tests.md) for examples and [mocking.md](mocking.md) for mocking guidelines.

## Seams: where tests go

A **seam** is the public interface you test at.

**Test only at agreed seams.** A seam is agreed when the spec's Testing Decisions, the ticket, or the repo's test plan names it. You can't test everything, so agreeing the seams up front puts the testing effort on the critical paths and the complex logic. Before you write any test, list the seams you will use. Before you test at a seam none of those names, list each such seam with one line on what it catches and what it misses, and ask the user. When you cannot ask, as a subagent or in a headless run, test at an agreed seam and list the proposed seam in your report.

When the interface's shape is in question (module depth, where the seam belongs), call the Skill tool with `pmatt-stack:codebase-design` for the vocabulary.

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies through a side channel, such as querying the module's own tables.
- **Tautological**: the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`), so it can never disagree with the code. Take expected values from a known-good literal, a worked example, or the spec.
- **Duplicate**: a second test of the same path and outcome, including the same rule asserted again at an outer seam. Cases that differ only in input share a table-driven test. An outer seam gets one success and one failure, for the wiring.
- **Source-text test**: a test that reads the product's source for a string or pattern. Enforce the pattern with a linter rule or a type, and check the behavior with a behavior test.
- **Testing the double**: a test of a fake, stub, or fixture rather than of the code under test. A fake earns tests only for the contract it shares with the real adapter, in one contract suite that runs against both.
- **Horizontal slicing**: all tests first, then all implementation. Bulk tests pin imagined behavior. Work in **vertical slices**: one test, then one implementation, each test a **tracer bullet** shaped by the last cycle.

## Rules of the loop

- **Plan slices by behavior, never by layer.** Before the first edit, list the slices in order, each with its behavior and the test that shows it. "The author can ask for approval" is a slice. "The schema", "the handlers", and "the page" are layers. The first slice is the thinnest path through every layer that its behavior needs. A table of rows for one rule is one slice. Migrations, wiring, and page markup belong to the slice whose behavior needs them.
- **Red before green.** Write the failing test first, then only enough code to pass it. Before a test is red, write at most a stub of the interface it calls.
- **Red for the intended reason.** Run the new test before the change and read the failure. If it passes, or fails for an unrelated reason such as a typo or a broken fixture, fix the test first.
- **Red again after green.** Make one edit that breaks the asserted behavior, see the test fail, and revert. A test that stays green is loose: tighten it. This break adds to the first red run and never replaces it, because a test written after the code cannot shape the code.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Run what the change reaches.** While you build, run the test plan's Affected run, or the test files you touch. When one run of a test file takes over a minute, run red and green by test name, and run the whole file once at the end.
- **Fix the code, not the test.** Change a test only when the expected behavior changed, and say why. Keep existing assertions as strict as they were.
- **Focused first.** For a bug, first land the one regression test that would have caught it, then add sibling coverage. For a flaky bug, make the test deterministic and name the signal it locks down.
- **Tidy only after green, within the `garden-within-the-diff` limits.** Before you tidy, call the Skill tool with `pmatt-stack:principles` and read `garden-within-the-diff.md`.

## Record the slices

When the work has more than one slice, run each red and green step through `<dir>/scripts/slice.mjs`, with `<dir>` as this skill's base directory:

```bash
node <dir>/scripts/slice.mjs start <the commit your work starts from>
node <dir>/scripts/slice.mjs red "<behavior>" --expect "<text that only the failure prints>" -- <test command>
node <dir>/scripts/slice.mjs green
node <dir>/scripts/slice.mjs list
```

- `red` records the slice only when the test fails and prints the expected text. It refuses a second slice while one is still open. It also refuses when more than 30 lines of code came before the test. When it refuses because of those lines, remove the code that no red test asked for, and write it again once its test is red.
- `green` runs the open slice's command again and records the code that the slice added. After a tidy, or after you merge another branch in, run `green` once more, so that those lines do not count against the next slice. When no slice is recorded yet, run `start` again with the new commit instead.
- `list` prints the slices for your report.

## Report the evidence

End your report with:

- The output of `slice.mjs list`. For a single slice, give the failing-before test or check, and its failure.
- The passing-after run, and nearby checks you ran.
- Without a failing-before run, why, and the closest check you used.
