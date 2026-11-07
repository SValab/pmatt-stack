### Feature

**You own the design. Plan, review, verify.** Delegate implementation. Stay in the lead.

This playbook builds a feature that fits one session. A build that spans sessions goes to the planning chain (the router's Planned multi-session work section).

1. Run **how** over the affected subsystem.
2. Run **architect** for parallel design exploration.
3. Write the throughput checkpoint as four task-list items. A dimension that genuinely does not apply (single file, no fan-out) keeps its item with `n/a: <reason>` rather than being dropped:
   - **Blocking first steps.** Gates run before fan-out.
   - **Independent workstreams.** Disjoint files, services, or layers parallelize. Shared writes serialize.
   - **Shared mutable state.** Default to splitting the target (the `separate-before-serializing-shared-state` principle). Serialize only for real invariants.
   - **Smallest safe decomposition.** If one worker is best, name why.
4. Delegate code-writing to a subagent on the feature role in `references/models.md` with a specific scope: file paths, the named data shape and its organizing structure per the `model-in-data` principle (a state machine over scattered booleans, a table or registry over branching, a typed model over repeated shape assumptions, chosen before the delegate writes logic), and success criteria. Pick each subagent's effort per the router's Subagents section. When the implementation admits several valid shapes (error handling, abstraction layer, test structure), delegate via **arena** instead, so the runners surface the alternatives and the judge guards the pick. This is mandatory: no skip-with-reason, and the `laziness-protocol` principle does not override it, because the gain is review separation, not lines saved. A subagent that cannot spawn satisfies this by owning the diff directly with the same review separation. No "standing by" reply that waits on a nested agent. Comments per the router's Comments section. Surgical edits, re-grounded against the source for upstream-derived files. Port shared-primitive improvements to all consumers and verify each. Commit liberally.
5. Verify on the real surface through the project's `verify-<app>` skill. With no such skill, say so, offer **create-verification-skill**, and report the change as unverified on that surface. "Inconclusive" or wrong-surface is not a pass. Flag it.
6. Rebase into small, ordered commits. Stack follow-ups. Use the `sequence-verifiable-units` principle: build, verify, and commit each small unit before the next.
7. If the design is contested, run **interrogate** before shipping.
8. Run the Opening a PR playbook.

Code-coupled work (one feature, one migration) goes to a single owner with the checkpoint inline. That owner fans out internally after the blocking phase. Parent-level fan-out is for slices that produce independent artifacts (audits, cross-subsystem investigations, competing experiments). Rewrite the checkpoint at phase boundaries. Spawn a fresh owner rather than chaining interrupts.

**Reply:** what you built, what you chose and why, the throughput checkpoint, open decisions. Tables for design alternatives.
