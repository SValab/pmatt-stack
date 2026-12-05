# The test plan

A repo's test plan is the `## Test plan` section of its `CODING_STANDARDS.md`. It says at which seam each kind of behaviour gets its one test, which journeys get an end-to-end test, and how long a run may take. `code-review` enforces it like any other written standard. Keep it under a page, and change it only when a seam, a journey, or a budget changes.

## Layout

```markdown
## Test plan

### Seams

| Behaviour | Seam | Example |
|---|---|---|
| A rule or calculation with no I/O, such as validation, parsing, or pricing | a plain function test | `test/rules/price.test.ts` |
| A module that reads or writes an outside system | an integration test against the real system, or a fake at that system's edge | `test/db/orders.test.ts` |
| A journey listed below | an end-to-end test through the running app | `e2e/checkout.spec.ts` |

### Journeys

- <each journey that gets an end-to-end test: its success path and its main failure path>

### Runs

- Affected: `<command that runs only the tests a change reaches>`, while you build.
- Full: `<command>`, once per ticket. Budget: <minutes>.
- Slow: `<command>`, once per spec and before a PR is marked ready, or "none".

### Rules

- One behaviour, one test, at the seam above. A test at an outer seam proves only the wiring: one success and one failure.
- Cases that differ only in input are rows of one table-driven test.
- A test checks what the code does: it never reads the product's source text, and never counts calls to a mock.
- A test's name says the behaviour, never a ticket or criterion number.
```

## Defaults

Until a repo has a test plan, use these:

- A rule with no I/O gets a plain function test, even when users reach it through a page, a CLI, or an API.
- An end-to-end test covers a journey, never a rule. When an end-to-end test fails on a rule, the rule's function test fails too.
- Budgets: the full run under 10 minutes, and one ticket's tests under 2 minutes.

## Keep the suite fast

When the full run goes over its budget, fix the cause before you add tests. Start with the slowest files in the runner's timing report.

- **Start expensive setup once per file or worker.** A server, a browser, a spawned process, or a restored database starts once, not per test. Between tests, use the cheapest reset that isolates them, such as a rolled-back transaction, truncated tables, or a fresh temp folder.
- **Run files in parallel** with the runner's own workers. Give each worker its own database, port, and temp folder.
- **Move a rule down a level.** A rule tested through a spawned process or the running app moves to a function test, and one wiring test stays at the outer seam.
- **Split off a slow run.** When the journeys alone go over the budget, make them the Slow run.

## Affected runs

Most runners can run only the tests a change reaches: Vitest `vitest related <files>` or `--changed <ref>`, Jest `--findRelatedTests <files>` or `--changedSince <ref>`, pytest with `pytest-testmon`, `nx affected`, and Turborepo's `--affected` flag. With none of these, run the test files beside each changed file and beside each file that imports it.

## Beyond example tests

The plan names these when the repo uses them.

- **Property-based tests** (fast-check, Hypothesis) state one rule over generated inputs. One property can replace a table of examples for a parser, a serializer, or a calculation.
- **Mutation testing** (Stryker, mutmut, PIT) changes the code and checks that some test fails. Run it now and then on core logic, never on every change. It finds tests that cover a line but catch no bug there.
