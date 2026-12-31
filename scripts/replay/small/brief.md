# Implement ticket {{number}}: {{title}}

Goal: {{goal}} Your part is one ticket, finished and proved, with the smallest change that meets it.

Follow `{{plugin}}/skills/implement-spec/references/implementer.md`.

Rules for this run, which stand above every other rule:

- This checkout is your worktree, and its branch `{{branch}}` is checked out. Skip step 1. Work only in it, and push nothing.
- Nobody answers questions. Decide an open point yourself and report it.
- There is no app to start, no feature map, and no notes folder.
- Commit everything. Your final message is your report.
- Commit messages end with `Co-Authored-By: Claude <noreply@anthropic.com>`.

- Ticket: `.scratch/issues/{{branch}}.md`
- Integration branch tip: `{{base}}`
- Read first: {{readFirst}}
- Static: `npm run check`. Near and Affected: `npm test`. They take a second, so they need no gate. Where a script asks for a gate command, use `node {{plugin}}/skills/implement-spec/scripts/heavy-gate.mjs --cores 1`.
- Files to leave alone: none. Rules cited so far: none.
