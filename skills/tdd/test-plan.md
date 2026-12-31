# The test plan

A repo's test plan is the `## Test plan` section of its `CODING_STANDARDS.md`. It says at which seam each kind of behaviour gets its one test, which journeys get an end-to-end test, and how long a run may take. `code-review` enforces it like any other written standard. Keep it under a page, and change it only when a seam, a journey, or a budget changes.

## Layout

```markdown
## Test plan

### Seams

| Behaviour | Seam | Size | Example |
|---|---|---|---|
| A rule or calculation with no I/O, such as validation, parsing, or pricing | a plain function test | small | `test/rules/price.test.ts` |
| A module that reads or writes an outside system | an integration test against the real system, or a fake at that system's edge | medium | `test/db/orders.test.ts` |
| A journey listed below | an end-to-end test through the running app | large | `e2e/checkout.spec.ts` |

### Journeys

- <each journey that gets an end-to-end test: its success path and its main failure path>

### Runs

- Static: `<command that runs the checks with no tests, such as typecheck, lint, and format>`, while you build.
- Near: `<command that runs only the tests beside a change>`, while you build.
- Affected: `<command that runs every test a change reaches>`, once per ticket, on its last commit before the merge.
- Full: `<command>`, once per merge. Budget: <minutes>.
- Slow: `<command>`, once per spec and before a PR is marked ready, or "none".
- Browser: `<command that runs only the browser tests>`, after a merge that changes a page, or "none".
- Mutation: `<command that mutates only the lines a diff changed>`, once per ticket in review, or "none".

### Rules

- One behaviour, one test, at the seam above. A test at an outer seam proves only the wiring: one success and one failure.
- Cases that differ only in input are rows of one table-driven test.
- A test checks what the code does: it never reads the product's source text, and never counts calls to a mock.
- A test's name says the behaviour, never a ticket or criterion number.
- A test stays within its size's time limit, and the runner's per-test timeout enforces it.
- A test of a time limit, a retry, or a timeout runs on a fake clock and never asserts on wall time.
```

## Defaults

Until a repo has a test plan, use these:

- A rule with no I/O gets a plain function test, even when users reach it through a page, a CLI, or an API.
- An end-to-end test covers a journey, never a rule. When an end-to-end test fails on a rule, the rule's function test fails too.
- Sizes, modeled on Google's test sizes: a **small** test runs in one process with no disk, network, subprocess, or sleep, in under 100 ms. A **medium** test may use local processes, temp files, local git, and localhost, in under 10 s. A **large** test drives a journey. Most tests are small.
- Budgets: the full run under 10 minutes, and one ticket's tests under 2 minutes.

## Keep the suite fast

When the full run goes over its budget, fix the cause before you add tests. Start with the slowest files in the runner's timing report. For more than a quick fix, call the Skill tool with `pmatt-stack:test-performance`, which holds the full method and measured results.

- **Start a shared service once per run.** A database or broker in a container starts once, in the runner's global setup, and each test file gets its own database or schema copied from a template. A container per test file multiplies start time and memory by the file count. A server, a browser, or a spawned process starts once per file or worker, not per test. Between tests, use the cheapest reset that isolates them, such as a rolled-back transaction, truncated tables, or a fresh temp folder.
- **Build a read-only fixture once per run.** Build a fixture that tests only read or copy, such as a seeded git repo or a database image, once on disk in the runner's global setup. Each test then copies it. Copying a folder costs far less than replaying the commands that built it. A module-level cache lasts only one file when the runner gives each file its own process.
- **Run files in parallel** with the runner's own workers. Give each worker its own database, port, and temp folder.
- **Move a rule down a level.** A rule tested through a spawned process, real git, or the running app moves to a function test, and one wiring test stays at the outer seam.
- **Make timing deterministic.** A test that passes alone and fails under load is broken. Put it on a fake clock or an injected deadline, and never fix it with a rerun or a longer timeout.
- **Split off a slow run.** When the journeys alone go over the budget, make them the Slow run.

## Affected runs

Most runners can run only the tests a change reaches: Vitest `vitest related <files>` or `--changed <ref>`, Jest `--findRelatedTests <files>` or `--changedSince <ref>`, pytest with `pytest-testmon`, `nx affected`, and Turborepo's `--affected` flag. For Near, run the changed tests, and the test files beside each changed file and beside each file that imports it. Without a tool for Affected, use that selection for both.

## Beyond example tests

The plan names these when the repo uses them.

- **Property-based tests** (fast-check, Hypothesis) state one rule over generated inputs. One property can replace a table of examples for a parser, a serializer, or a calculation.
- **Mutation testing** (Stryker, mutmut, PIT) changes the code and checks that some test fails. It finds tests that cover a line but catch no bug there. A test count and line coverage both miss those tests. Scoped to the lines a diff changed, it is cheap enough for each ticket's review, as the plan's Mutation run. Run it on whole core modules now and then.
