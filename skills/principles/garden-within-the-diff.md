# Garden Within the Diff

Tidy code while you change it, but only inside the change. Each cleanup stays small, labelled, and easy to revert, so no change goes in that nobody agreed to.

**Why:** A reviewer who suggests a cleanup that the implementer is not allowed to make wastes a fix pass, and the finding stays open. One set of limits, read by both, decides which cleanups go in now and which wait for a ticket.

## Keep each cleanup inside four limits

1. **Area.** A cleanup touches only the lines or functions that the change's diff already touches, or the test files that the change adds. A smell outside that area becomes a follow-up, never an edit.
2. **Commit.** Each cleanup goes in its own commit, titled `Tidy: <what>`, after the commits that make the change. Leave the commit that holds the failing-first test as it is.
3. **No behaviour change.** Every test that passed before a tidy commit passes after it. A cleanup that would change behaviour is scope, not gardening.
4. **Allowed kinds only.** These four kinds are gardening:
   - Rename for clarity.
   - Extract code that the diff duplicates.
   - Delete dead code that the change itself made dead.
   - Reuse a helper that already exists.

   Moving files, changing interfaces, and reshaping modules wait for a ticket.

## Sort each review finding into one of three kinds

- **Blocking.** The change breaks a documented standard or the spec. Fix it before the change merges.
- **Garden.** A cleanup that fits limits 1 to 4. The implementer may make it in a `Tidy:` commit or leave it.
- **Follow-up.** A real problem outside the limits. File it on the tracker as its own ticket, and keep it out of this change.

When you are unsure which kind a finding is, treat it as a follow-up.
