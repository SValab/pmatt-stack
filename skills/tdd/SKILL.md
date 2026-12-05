---
name: tdd
description: Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", wants integration tests, or a bug fix needs a regression test.
---

# Test-Driven Development

TDD is the red → green loop. Consult every section on every cycle.

Read `GLOSSARY.md`, if it exists, so test names match the domain language, and respect the ADRs in the area you touch.

## When a test earns its place

Prefer no new test over a bad test. A bad test mostly tests mocks, pins implementation details, depends on timing or unrelated global state, needs expensive infrastructure for a small change, or would be deleted right after it proves the change. Config, glue, and plain wiring rarely earn a test of their own.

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

**Test only at agreed seams.** Before you write any test, list the seams under test: the ones a spec or ticket names, or proposed seams, each with a one-line note on what it catches and misses. Show the list and proceed unless the user objects. When the user is away, list the seams in your report.

When the interface's shape is in question (module depth, where the seam belongs), call the Skill tool with `pmatt-stack:codebase-design` for the vocabulary.

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies through a side channel, such as querying the module's own tables.
- **Tautological**: the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`), so it can never disagree with the code. Take expected values from a known-good literal, a worked example, or the spec.
- **Duplicate**: a second test of the same path and outcome. Give each behavior one test. Cases that differ only in input share a table-driven test.
- **Testing the double**: a test of a fake, stub, or fixture rather than of the code under test. A fake earns tests only for the contract it shares with the real adapter, in one contract suite that runs against both.
- **Horizontal slicing**: all tests first, then all implementation. Bulk tests pin imagined behavior. Work in **vertical slices**: one test, then one implementation, each test a **tracer bullet** shaped by the last cycle.

## Rules of the loop

- **Red before green.** Write the failing test first, then only enough code to pass it.
- **Red for the intended reason.** Run the new test before the change and read the failure. If it passes, or fails for an unrelated reason such as a typo or a broken fixture, fix the test first.
- **Red again after green.** Make one edit that breaks the asserted behavior, see the test fail, and revert. A test that stays green is loose: tighten it.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Run by test name once a file is slow.** When one run of a test file takes over a minute, run red and green by test name, and run the whole file once at the end.
- **Fix the code, not the test.** Change a test only when the expected behavior changed, and say why. Keep existing assertions as strict as they were.
- **Focused first.** For a bug, first land the one regression test that would have caught it, then add sibling coverage. For a flaky bug, make the test deterministic and name the signal it locks down.
- **Tidy only after green, within the `garden-within-the-diff` limits.** Before you tidy, call the Skill tool with `pmatt-stack:principles` and read `garden-within-the-diff.md`.

## Report the evidence

End your report with:

- The failing-before test or check, and its failure.
- The passing-after run, and nearby checks you ran.
- Without a failing-before run, why, and the closest check you used.
