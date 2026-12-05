# Consolidation

Parallel tickets built the same shape more than once, and each added tests on its own. You fold each duplicate shape into one copy, and consolidate the spec's tests. You work in the main checkout, on the integration branch tip. Read the duplicate shapes under the run log's Duplicate shapes heading, and the diff from the default branch to the integration branch tip.

1. Call the Skill tool with `pmatt-stack:principles` and read `redesign-from-first-principles.md` and `outcome-oriented-execution.md`.
2. Fold each duplicate shape in its own `Tidy: <what>` commit: move every caller to one copy, delete the others, and keep behaviour unchanged.
3. Call the Skill tool with `pmatt-stack:consolidate-tests`, with the diff from the default branch to the integration branch tip as the scope, and the suite count and minutes from your brief. Its final full run is your run.
4. Report each fold you made, each duplicate you left with the reason, and the consolidation's report.
