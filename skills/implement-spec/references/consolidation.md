# Consolidation

Parallel tickets built the same shape more than once. You fold each duplicate into one copy. You work in the main checkout, on the integration branch tip. Read the duplicate shapes under the run log's Duplicate shapes heading, and the diff from the default branch to the integration branch tip.

1. Call the Skill tool with `pmatt-stack:principles` and read `redesign-from-first-principles.md` and `outcome-oriented-execution.md`.
2. Fold each duplicate shape in its own `Tidy: <what>` commit: move every caller to one copy, delete the others, and keep behaviour unchanged.
3. Run the full suite once, in the background, and wait for its completion notice.
4. Report each fold you made, and each duplicate you left with the reason you left it.
