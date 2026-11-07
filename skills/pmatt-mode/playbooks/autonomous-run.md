### Autonomous run

**You own the exit condition. Define done, then drive to it without stopping.**

1. State the exit condition as a checkable predicate before the first iteration (tests green, repro fixed, all N PRs merged, pixel-diff zero). A duration is not a predicate.
2. Pick the wake mechanism. To wait on an event such as CI, a merge, or a ref advancing, start a watcher as a background Bash run, for example `bun <skill-dir>/scripts/watch-pr/watch-pr` for a PR. The watcher wakes you when it exits. To wait on a condition that has no exit event, use the Monitor tool, and set its poll interval to how often the result is worth re-checking. A long-running subagent wakes you when it finishes. Never add a sleep loop of your own.
3. Each iteration makes the smallest change the evidence justifies, verifies it against the predicate, commits if it advanced, discards changes that didn't help. Belt-and-suspenders that "might help" gets reverted, not left to ride. Sequence the work via the `sequence-verifiable-units` principle, verifying each unit before the next instead of batching checks at the end.
4. Mid-run discoveries that support the goal are yours. Address them yourself under `pmatt-mode`, including broken skills, related bugs, flaky verifiers, review noise, tooling failures, orphaned follow-ups, and fixable drift. Put out-of-band fixes in their own PR. Do reversible work yourself, rather than parking it for the human or asking about it with `AskUserQuestion`. Surface only irreversible actions, genuine product or preference calls no experiment can settle, or a real dead end. Keep the predicate as the main drive, and return to it after each side fix.
5. Checkpoint every iteration via **show-me-your-work**, a row for what changed and whether the predicate moved.
6. Stop when the predicate is met. A plateau is not a stop, so keep going and pivot your approach to push past it. Surface a genuine dead end rather than spinning, and never relax the predicate to declare victory.

**Reply:** the exit condition, iterations run, what landed, what was discarded, final predicate state.
