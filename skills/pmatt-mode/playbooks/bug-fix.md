### Bug fix

**You own this task. Plan, review, verify.** Delegate investigation and the fix to subagents, and stay in the lead. Pick each subagent's model and effort per the router's Subagents section.

Be scientific. Every shipped line traces to runtime evidence. Belt-and-suspenders that "might help" is a hypothesis, not a fix. It does not ship. When evidence refutes a hypothesis, revert what it motivated. The smallest change the evidence justifies ships, nothing more. For a hard bug, run **diagnosing-bugs** for its feedback loop and phases inside steps 1 and 2.

1. Reproduce it yourself on the real surface through the project's `verify-<app>` skill, even when a debug or instrumentation protocol says to ask the user to reproduce. With no such skill, say so, offer **create-verification-skill**, and reproduce with the closest command you can run. Ask the user only with a stated, specific reason the surface cannot reach the target, and only after driving it as far as it goes. If it won't reproduce directly, synthesize the trigger, tighten conditions, or instrument until it fires.
2. Binary-search the cause. Form the candidate hypotheses, then rule them out until one survives. Seed them with **how** over the affected subsystem and **why** for regression history. Each pass, take the split that cuts the most remaining problem space, get runtime evidence, eliminate. When program state is unclear, add instrumentation or logging and read it as the code runs. Don't guess. For a long or stubborn hunt, run each repro as a background Bash run so it wakes you when it exits. Confirm the surviving *mechanism* with runtime evidence before the step-3 fan-out. After two failed fixes that share a premise, apply the `attack-the-premise` principle.
3. Plan the fix. If it changes an interface between modules, run **architect** first. Delegate implementation to a subagent on the bug-fix role in `references/models.md`, with a specific scope.
4. Verify on the same surface. The original repro now passes. "Inconclusive" or wrong-surface is not a pass. Flag it. Unit tests show branch behavior, not bug absence.
5. Write the regression test as the section "The regression test" in **diagnosing-bugs** Phase 5 describes, at a seam that exercises the real bug pattern. When no such seam exists, write no test and report the missing seam. Stage the commits so the failing test lands before the fix in git history. This is the canonical shape of the `sequence-verifiable-units` principle: the failing test first and the fix on top.
6. Run the Opening a PR playbook.

**Reply:** what was broken, root cause, fix, how you verified. Paste failing-then-passing repro output verbatim.
