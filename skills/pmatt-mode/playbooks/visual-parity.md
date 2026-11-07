### Visual parity

**You own pixel-exact equivalence. The baseline is the spec. You do not touch it.** Equivalence is verified by image diff, not by eye.

1. Establish the baseline first, before any migration: a visual regression harness that screenshots the current component across its states, plus the target when matching two implementations. No baseline, no parity claim. A blocking prerequisite, not a follow-up.
2. Anti-shortcut clauses, stated and held: no harness modifications, no baseline tampering, no component restructuring to make a diff pass. If the baseline looks wrong, stop and ask, don't edit it.
3. Migrate one component at a time. Parallelize with one owner per component, each spawned with `isolation: "worktree"` and told which branch to check out (the `separate-before-serializing-shared-state` principle). Shared primitives migrate first as a blocking phase.
4. Verify each component against its baseline by image diff on the real surface through the project's `verify-<app>` skill. With no such skill, say so and offer **create-verification-skill**. A nonzero diff is a fail. Investigate the pixel delta. Rerun the diff per component, as a background Bash run when it is slow, until it is zero.
5. Run the Opening a PR playbook per component or per safe batch.

**Reply:** components migrated, the diff result for each, the baseline harness location, what's left.
