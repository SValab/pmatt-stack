# Garden Within the Diff

Tidy code while you change it, but only inside the change. Each cleanup stays small, labelled, and easy to revert, so no change goes in that nobody agreed to. A spec does not grow by itself: what lies outside it gets filed, not built.

**Why:** A reviewer who suggests a cleanup that the implementer is not allowed to make wastes a fix pass, and the finding stays open. A review that turns every finding into a ticket to build makes a spec grow without end, because each new ticket's review files more tickets. One set of limits and one set of kinds, read by reviewer and implementer alike, decide what goes in now, what gets built for the spec, and what waits.

## Keep each cleanup inside four limits

1. **Area.** A cleanup touches only the lines or functions that the change's diff already touches, or the test files that the change adds. An extraction of duplicated code may also reach every copy of the same shape in a file that the diff already changes. A smell outside that area becomes a follow-up, never an edit.
2. **Commit.** Each cleanup goes in its own commit, titled `Tidy: <what>`, after the commits that make the change. Leave the commit that holds the failing-first test as it is.
3. **No behaviour change.** Every test that passed before a tidy commit passes after it. A cleanup that would change behaviour is scope, not gardening.
4. **Allowed kinds only.** These five kinds are gardening:
   - Rename for clarity.
   - Extract code that the diff duplicates, together with the copies in the files that the diff changes.
   - Delete dead code that the change itself made dead.
   - Reuse a helper that already exists.
   - Change an interface, such as a function's parameters, when every caller of it lies in lines that the diff already changes. A change that reaches any caller outside the diff is not gardening.

   Moving files and reshaping modules wait for a ticket.

## Sort each review finding into one of five kinds

In this section, the spec is the spec or parent ticket that the change's ticket belongs to. When the change's ticket belongs to no spec, a finding that would be a spec bug or a spec gap is a follow-up.

| Kind | What it is | What happens to it |
|---|---|---|
| **Blocking** | The change breaks a documented standard or the spec. | Fixed before the change merges. |
| **Garden** | A cleanup that fits limits 1 to 4. | The change's fix round may make it once, in a `Tidy:` commit. A garden finding that the fix round leaves stays in the review report and is never filed. |
| **Spec bug** | A defect in code that an earlier ticket of the same spec changed. A smell is never a spec bug. | Filed as a new ticket of the spec, labelled `ready-for-agent`, with a `Spec bug from: <ticket>` line naming the ticket that caused it. When the ticket under review has its own `Spec bug from:` line, the new ticket is labelled `ready-for-human`, so the chain stops after one step. |
| **Spec gap** | The spec is silent or wrong about something the change needs. | Filed as a new ticket of the spec, labelled `needs-info`, holding the question. The ticket is built only after a person answers the question or changes the spec. |
| **Follow-up** | Any other real problem or suggestion. This covers a bug, an enhancement, or a cleanup that lies outside the spec, and a cleanup in the spec's code that fails limits 1 to 4. | Filed on the backlog, outside the spec, labelled `needs-triage`, only when it passes the filing bar below. A follow-up that fails the bar stays in the review report and is never filed. Before you file, read the backlog. When an item there already covers the finding, comment on that item instead. The spec's work never builds a backlog item. |

The labels are the triage roles that the triage labels doc maps to the tracker's strings. The issue tracker doc says how to file a ticket of the spec and where the backlog is. When the issue tracker doc names no backlog, a backlog item is a ticket outside every spec. In a local markdown tracker, a backlog item is a file in `.scratch/backlog/`. When you are unsure which kind a finding is, treat it as a follow-up.

## File a follow-up only when it passes the filing bar

A product defect always passes the bar. A product defect is wrong behaviour in anything the product does, even where no user sees it: a page, an API, a background job, a scheduled task, an import, or an integration. A cron job that skips records nobody looks at is a product defect. So are a hole in security or access control, a step that a legal or business rule requires but the product lets someone skip, and a wrong amount of money or stock. To pass, the defect must be one that the product's real inputs, callers, or schedule can trigger. A defect that needs conditions the scope record rules out is not a finding.

Any other follow-up, such as a cleanup or a suggestion, passes the bar when both of these hold:

1. **It does harm.** Left as it is, it can harm a user or the business, lose or corrupt data, or mislead the next person who changes the code. Code misleads when a new reader cannot tell, in 30 seconds, where a value comes from or what can change it (the `minimize-reader-load` test).
2. **It is in scope.** It concerns usage that someone has observed, or usage that the project's scope record, `docs/agents/scope.md`, puts in scope. A speculative case fails the bar (`laziness-protocol`). A case that the scope record rules out is not a finding, so leave it out of the report too.

Duplication follows the rule of three. Two copies of the same shape are a note in the report. The third copy is a finding. It is garden when every copy sits in a file that the diff changes. Otherwise it is a follow-up. In product code it passes the bar, because the next change will fix one copy and miss the others. In developer-only code, the next paragraph decides.

Developer-only code needs harm that has already happened. Developer-only code is code that only developers run, such as tests, test helpers, build scripts, and dev tooling. In it, a follow-up passes the bar only when something has already gone wrong: copies that already behave differently, or a test or check that passes without checking what it claims. Copies that differ only in wording, such as a failure message, do not count. "A later change might miss a copy" does not count either.

The chain stops after one step. When the change under review builds a backlog item that an earlier review filed as a follow-up, and that item is not a product defect, the review of this change files only the follow-ups that are product defects. Every other follow-up stays in the report. This matches the spec-bug rule above, and the limit stops each cleanup's review from filing the next cleanup.

A follow-up that recurs becomes a check. When the backlog already holds an item for the same problem in another place, file one item that adds a check to the repo's check command. The check, such as a lint rule, a test, or a script, catches every instance. Link the existing item to the new item, rather than filing a new item per instance (`encode-lessons-in-structure`). A blocking finding that recurs becomes a check too: `implement-spec` adds that check during the build.
