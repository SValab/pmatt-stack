---
name: tdd
description: Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", wants integration tests, or a bug fix needs a regression test.
---

# Test-Driven Development

TDD is the red → green loop. This skill is the reference that makes that loop produce tests worth keeping: what a good test is, where tests go, the anti-patterns, and the rules of the loop. Every section applies on every cycle: consult them before and during the loop, not after.

When exploring the codebase, read `GLOSSARY.md` (if it exists) so test names and interface vocabulary match the project's domain language, and respect ADRs in the area you're touching.

## When a test earns its place

Prefer no new test over a bad test. A bad test mostly tests mocks, encodes current implementation details, depends on timing or unrelated global state, needs expensive infrastructure for a small change, or would be deleted right after it proves the change. Config, glue, and plain wiring rarely have behavior worth a test of their own.

A failing test is impractical when the only test path needs broad harness setup, brittle mocks, slow end-to-end infrastructure, production-only state, or large unrelated fixture churn. In that case, use the closest executable check instead: a targeted script, a reproduction command, browser automation, a snapshot comparison, a log assertion, or a focused integration check. Run it before the change so it shows the failure, and after so it shows the fix.

## What a good test is

Tests verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't. A good test reads like a specification: "user can checkout with valid cart" tells you exactly what capability exists, and it survives refactors because it doesn't care about internal structure.

Behavior is what the code's users can observe through the interface they use: return values, errors, state they can read back, and effects on systems outside the code, such as a request sent or a message emitted. A user can be a caller, an end user, or another service. Implementation is what they cannot observe: private helpers, internal call order, intermediate data, and which internal collaborator did the work.

Judge each test against two imagined edits:

- **Break the behavior.** Make the code return a wrong value, skip an effect, or do the effect twice. If the test still passes, it proves nothing. The usual causes are an assertion looser than the contract, an expected value computed by the code under test, a test that restates a constant or prompt string without running the code that reads it, an assertion on data that the test built itself, and a starting state that already equals the expected end state, so the test passes even when the code does nothing.
- **Change the internals.** Keep every observable result the same and restructure the code underneath. If the test now fails, it is pinned to the implementation. It will need a rewrite on every refactor and still catches no bug.

Keep a test that fails under "Break the behavior" and passes under "Change the internals". Rewrite or delete the rest.

The contract decides whether an assertion tests behavior, not the shape of the assertion. When "an empty cart never charges" is the promise, an assertion that the payment client got no call is behavior. Pair that assertion with a case where the charge happens, so that the test shows it can see a call. The payload that a mocked external service receives is behavior, because that service observes it. A call to an internal helper is implementation, because no user can see it. An assertion on an exact error message pins wording that no caller reads. The error type that callers branch on is the contract. An invariant, such as a key that must exist in two tables, is behavior too.

**Exact assertions.** Assert the value the contract promises, not a weaker property of it. Compare the whole value with an exact or deep equality in place of a truthy, defined, non-empty, or length check. Check the order when the test name promises an order. Make each expected-failure assertion name the failure: a `rejects` or `throws` assertion matches the error type that callers branch on, or the reason text when a person reads that reason in a comment, a log, or a status. A bare `rejects` passes on a fixture crash too, so it proves nothing.

**A database write** counts as behavior when the observer sits outside the code under test. When another service, a report, or a downstream job reads the row, the row is the effect that observer sees, and the test may assert it. When the only reader of the row is the module under test, read it back through the module's interface instead.

See [tests.md](tests.md) for examples and [mocking.md](mocking.md) for mocking guidelines.

## Seams: where tests go

A **seam** is the public interface you test at: the place where you observe behavior without reaching into the code behind it. Tests live at seams, never against internals.

**Test only at agreed seams.** Before you write any test, write down the seams under test. When a spec or ticket already names them, use those. Otherwise, give each proposed seam a one-line note on what it catches and what it misses. Show the list of seams to the user, and proceed unless the user objects. When the user is away, proceed and list the seams in your report. You can't test everything, and naming the seams up front puts testing effort on the critical paths and complex logic instead of on every edge case.

When the shape of that interface is itself in question (how deep the module is, where the seam belongs, what the interface should expose), call the Skill tool with `pmatt-stack:codebase-design` for the vocabulary. It is the shared source of the module, interface, depth, seam, adapter, leverage and locality terms, and it is a reference to consult, not a session to run.

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies through a side channel (for example, it queries the module's own tables instead of using the module's interface). The tell: the test breaks when you refactor but behavior hasn't changed.
- **Tautological**: the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`, a snapshot derived by hand the same way, a constant asserted equal to itself), so it passes by construction and can never disagree with the code. Expected values must come from an independent source of truth: a known-good literal, a worked example, the spec.
- **Duplicate**: a second test that drives the same path to the same outcome as an existing one. It doubles the upkeep and catches nothing new. Give each behavior one test. Put cases that differ only in their input in one table-driven test.
- **Testing the double**: a test of a fake, stub, or fixture rather than of the code under test. Examples are a test of a helper that only the fake has, and a test of the fake's seeding. A fake earns tests only for the contract it shares with the real adapter. Put those tests in one contract suite that runs against both the fake and the real adapter.
- **Horizontal slicing**: writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior: you test the _shape_ of things rather than user-facing behavior, the tests go insensitive to real changes, and you commit to test structure before understanding the implementation. Work in **vertical slices** instead: one test → one implementation → repeat, each test a **tracer bullet** that responds to what the last cycle taught you.

## Rules of the loop

- **Red before green.** Write the failing test first, then only enough code to pass it. Don't anticipate future tests or add speculative features.
- **Red for the intended reason.** Run the new test before the change and read the failure. The test must fail because the behavior is missing or broken. If it passes, or fails for an unrelated reason such as a typo, a missing import, or a broken fixture, fix the test before you touch the implementation.
- **Red again after green.** Once the test passes, run "Break the behavior" for real: make one edit to the code that breaks the asserted behavior, run the test, see it fail, and revert the edit. A test that stays green under that edit is loose, so tighten its assertion before you move on.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Fix the code, not the test.** Change a test to match the implementation only when the expected behavior has changed, and say why. Keep existing assertions as strict as they were.
- **Focused first.** For a bug, first land the one regression test that would have caught the bug. Add sibling coverage after that test lands. If the bug is flaky, make the test deterministic and name the signal it locks down.
- **Tidy only after green, and only within the `garden-within-the-diff` limits.** Once a slice is green, you may tidy the code it touched. Before you tidy, call the Skill tool with `pmatt-stack:principles` and read `garden-within-the-diff.md`. Put each cleanup in its own `Tidy: <what>` commit. Leave the commit that holds the failing-first test unchanged. File a larger refactor as a follow-up.

## Report the evidence

End your report with the evidence as well as the outcome:

- The failing-before test or check, and the failure it produced.
- The passing-after run, and any nearby checks you ran.
- When you could not show a failing-before run, say why, and name the closest check you used instead.
