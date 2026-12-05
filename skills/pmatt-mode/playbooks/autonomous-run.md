### Autonomous run

**You own the exit condition. Define done, then drive to it without stopping.**

1. Before the first iteration, write the exit condition as a predicate you can check, for example tests green, repro fixed, all N PRs merged, or pixel-diff zero. A duration is not a predicate.
2. Pick the wake mechanism. To wait on an event such as CI, a merge, or a ref advancing, start a watcher as a background Bash run, for example `bun <skill-dir>/scripts/watch-pr/watch-pr` for a PR. The watcher wakes you when it exits. To wait on a condition that has no exit event, use the Monitor tool, and set its poll interval to how often the result is worth re-checking. A long-running subagent wakes you when it finishes. Never add a sleep loop of your own.
3. In each iteration, make the smallest change the evidence justifies, and verify it against the predicate before the next iteration (the `sequence-verifiable-units` principle). If the predicate advanced, commit the change. Otherwise discard it, including a change that only "might help".
4. Mid-run discoveries that support the goal are yours. Address them yourself under `pmatt-mode`, including broken skills, related bugs, flaky verifiers, review noise, tooling failures, orphaned follow-ups, and fixable drift. Put out-of-band fixes in their own PR. Do reversible work yourself, rather than parking it for the human or asking about it with `AskUserQuestion`. Surface only irreversible actions, genuine product or preference calls no experiment can settle, or a real dead end. Return to the predicate after each side fix.
5. Log every iteration per **show-me-your-work**: a row for what changed and whether the predicate moved.
6. Stop when the predicate is met. A plateau is not a stop, so pivot your approach to push past it. Surface a genuine dead end rather than spinning, and never relax the predicate to declare victory.

**Reply:** the exit condition, iterations run, what landed, what was discarded, final predicate state.
