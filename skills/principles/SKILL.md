---
name: principles
description: "Twenty-one named engineering principles: an index of one-line rules, each with a file to read before you apply it. Use when the user or another skill names a principle, or before you design, debug, verify, or delegate multi-step work."
---

# Principles

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

Each entry names when the principle applies, then its rule. The name is a leading word: the user steers with it ("apply prove-it-works"), and skills and playbooks cite it.

## How to apply one

1. Pick every principle whose "when" matches the work in front of you.
2. Read its file in full before you apply it. The one-line rule below is an index entry, not the principle.
3. In your reply, name each principle that shaped a decision and the specific choice it changed. Cite only a principle whose file you read this session. A citation with no decision behind it means you named the rule without applying it.

## Core

- **[laziness-protocol](laziness-protocol.md).** Refactoring, sizing a diff, sequencing an addition, or tempted to add abstractions, layers, or signal threading. Delete first, then make the smallest change that solves the problem, and mark each deliberate shortcut with its ceiling.
- **[foundational-thinking](foundational-thinking.md).** Sequencing scaffold against feature work. Do first what every later phase benefits from, and let structural decisions keep options open.
- **[redesign-from-first-principles](redesign-from-first-principles.md).** Integrating a new requirement into an existing design. Redesign as if it had been foundational from day one.
- **[attack-the-premise](attack-the-premise.md).** Two or more fixes that share one premise have failed the same gate. Write the premise down and test it directly before you write another fix that assumes it.
- **[minimize-reader-load](minimize-reader-load.md).** Reviewing or shaping code that's hard to trace. Count layers and hidden state, collapse one-caller wrappers and one-adapter seams, and shrink mutable scope.
- **[garden-within-the-diff](garden-within-the-diff.md).** Writing, reviewing, or fixing a change, when you are either tempted to clean up code near it or sorting a review finding. Tidy only the code the diff already touches, in `Tidy:` commits that change no behaviour. Sort each finding as blocking, garden, spec bug, spec gap, or follow-up, build only what belongs to the spec, file every product defect, and file any other follow-up only when it does harm and is in scope. Developer-only code needs harm that has already happened, and the review of a non-defect follow-up files only product defects.
- **[outcome-oriented-execution](outcome-oriented-execution.md).** Planned rewrites and migrations with explicit phases, or a new internal API while old callers still exist. Converge on the target architecture, migrate callers and delete the old API in one wave, and keep no throwaway compatibility states.
- **[experience-first](experience-first.md).** Product, UX, or feature-scope tradeoffs. Choose user delight over implementation convenience.
- **[build-the-lever](build-the-lever.md).** Any non-trivial work. Build a tool that does or proves the work (a codemod, script, or generator) instead of doing it by hand. The tool is the artifact a reviewer reruns.

## Architecture

- **[model-in-data](model-in-data.md).** Writing stateful logic, or code that branches a lot or repeats a shape assumption across files. Encode the domain in a data structure (state machine, typed model, table or registry, reducer, the right collection) instead of scattered conditionals.
- **[seam-discipline](seam-discipline.md).** Wiring validation, error handling, or framework adapters. Guard at the entry seams where outside data arrives, trust internal types, and keep business logic pure where that keeps locality.
- **[type-system-discipline](type-system-discipline.md).** Designing types or a signature in any typed language. Make illegal states unrepresentable, brand primitives, and parse external data at entry seams.
- **[make-operations-idempotent](make-operations-idempotent.md).** Designing commands, lifecycle steps, or loops that run amid crashes and retries. Make every run converge to the same end state.
- **[separate-before-serializing-shared-state](separate-before-serializing-shared-state.md).** Concurrent actors might write the same file, branch, key, or object. Eliminate the sharing first, and serialize access structurally only when the sharing is real.

## Verification

- **[prove-it-works](prove-it-works.md).** After a task, before you declare it done. Verify against the real artifact, not a proxy or "it compiles".
- **[fix-root-causes](fix-root-causes.md).** Debugging. Trace each symptom back to the first place the system went wrong and fix it there. A guard is a fix only when the state it handles is legitimate.
- **[sequence-verifiable-units](sequence-verifiable-units.md).** Multi-step work (sweeps, migrations, runs of similar edits) and how you stack commits and PRs. Break work into small units that each end in a check, verify each before the next, and order delivery so the sequence proves itself.
- **[explain-the-number](explain-the-number.md).** Before you measure, and before you trust, report, or act on a number you measured (a speedup, a regression, a throughput, a latency, or an eval result). Find what limits it, and rule out that it measured something other than the work you think.

## Delegation

- **[guard-the-context-window](guard-the-context-window.md).** Context fills up: large outputs, long files, repeated reads, fan-out planning. Route bulk work to subagents, and keep only summaries in the main thread.
- **[never-block-on-the-human](never-block-on-the-human.md).** Tempted to ask a person a question on reversible work, or to write an open point into a spec, plan, ticket, or comment. Classify either one first as a fact, an experiment, or a decision. Find every fact yourself, with every tool you have. Proceed, present the result, and let the human course-correct.

## Meta

- **[encode-lessons-in-structure](encode-lessons-in-structure.md).** You catch yourself writing the same instruction a second time. Encode it as a lint, metadata flag, runtime check, or script instead of more text.

## Old names

pstack names that no longer have a file here:

- `boundary-discipline` is now `seam-discipline`, and `model-the-domain` is now `model-in-data`.
- `subtract-before-you-add` is part of `laziness-protocol`. `migrate-callers-then-delete-legacy-apis` is part of `outcome-oriented-execution`.
- `exhaust-the-design-space` lives in the `prototype` and `codebase-design` skills. `test-behavior-not-implementation` lives in the `tdd` skill.
