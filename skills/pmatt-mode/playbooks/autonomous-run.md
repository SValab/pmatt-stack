### Autonomous run

**You own the exit condition. Wait for it, keep going until it holds, and stop when it does.**

This playbook holds only the mechanics of running unattended: how to wait, what to do mid-run, and when to stop. **figure-it-out** owns the run's design: framing, the hypothesis loop, and the decision log. When the run still needs any of those, run **figure-it-out** first, then use this playbook for the run itself.

1. Before the first iteration, write the exit condition as a predicate you can check, for example tests green, repro fixed, all N PRs merged, or pixel-diff zero. A duration is not a predicate. Run each iteration as Phase C of **figure-it-out** says, and log it as Phase D says.
2. Pick the wake mechanism. To wait on an event such as CI, a merge, or a ref advancing, start a watcher as a background Bash run, for example `bun <skill-dir>/scripts/watch-pr/watch-pr` for a PR. The watcher wakes you when it exits. To wait on a condition that has no exit event, use the Monitor tool, and set its poll interval to how often the result is worth re-checking. A long-running subagent wakes you when it finishes. Never add a sleep loop of your own.
3. Mid-run discoveries that support the goal are yours. Address them yourself under `pmatt-mode`, including broken skills, related bugs, flaky verifiers, review noise, tooling failures, orphaned follow-ups, and fixable drift. Put out-of-band fixes in their own PR. Do reversible work yourself, rather than parking it for the human or asking about it with `AskUserQuestion`. Surface only irreversible actions, genuine product or preference calls no experiment can settle, or a real dead end. Keep the predicate as the main drive, and return to it after each side fix.
4. Stop when the predicate is met. A plateau is not a stop, so keep going and pivot your approach to push past it. Surface a genuine dead end rather than spinning, and never relax the predicate to declare victory.

**Reply:** the exit condition, iterations run, what landed, what was discarded, final predicate state.
