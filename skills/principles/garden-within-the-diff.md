# Garden Within the Diff

Tidy code only inside the change you make. Work outside the spec gets filed, not built.

**Why:** An out-of-limit cleanup wastes a fix pass, and filing every finding grows a spec without end.

## Keep each cleanup inside four limits

1. **Area.** Only lines or functions the diff touches, test files the change adds, and, for an extraction, every copy in a file the diff changes.
2. **Commit.** Its own `Tidy: <what>` commit, after the change's commits, leaving the failing-first test's commit alone.
3. **No behaviour change.** Every test that passed before passes after.
4. **Allowed kinds:** rename, extract code the diff duplicates, delete code the change made dead, reuse an existing helper, or change an interface whose every caller lies in changed lines.

## Sort each review finding into one of five kinds

The spec is the spec or parent ticket of the change's ticket. With no spec, a would-be spec bug or gap is a follow-up. When unsure, call it a follow-up.

- **Blocking**: breaks a documented standard or the spec. Fixed before merge.
- **Garden**: a cleanup inside the four limits. The fix round may make it once, or it stays in the report.
- **Spec bug**: a defect, not a smell, in code an earlier ticket of the spec changed. File a spec ticket, `ready-for-agent`, with a `Spec bug from: <ticket>` line, or `ready-for-human` when the reviewed ticket has its own such line.
- **Spec gap**: the spec is silent or wrong about something the change needs. File a spec ticket, `needs-info`, holding the question.
- **Follow-up**: any other bug, enhancement, or cleanup. File it on the backlog, `needs-triage`, only past the filing bar, or comment on a backlog item that already covers it. The spec's work never builds a backlog item.

The issue tracker doc says where spec tickets and the backlog live. Lacking a backlog, use tickets outside every spec, or `.scratch/backlog/` in a local tracker.

## The filing bar

| Follow-up | Filed when |
|---|---|
| **Product defect**: wrong behaviour in anything the product does, seen or not, such as a background job, a security hole, a skippable legal or business step, or a wrong amount of money or stock. | Always, when real inputs, callers, or a schedule can trigger it. |
| **Duplication**, by the rule of three, counting copies only in files the diff changes. | The third copy, in product code. In developer-only code, by the next row. |
| **Developer-only code**: tests, helpers, build scripts, dev tooling. | Only on harm already done: copies that behave differently (not just in wording), or a check that passes without checking. "A later change might miss a copy" is not harm. |
| **Anything else**. | When it does **harm** (to a user, the business, or data, or by misleading a reader who cannot tell in 30 seconds where a value comes from or what changes it, per `minimize-reader-load`) and is in **scope** (observed usage, or usage `docs/agents/scope.md` covers). A speculative case fails scope, per `laziness-protocol`. |

A case the scope record rules out is not a finding, and stays out of the report.

**The chain stops after one step.** When a change builds a backlog item that is not a product defect, its review files only product defects.

**A recurring finding becomes a check.** When the backlog already holds the same problem elsewhere, file one item adding a check (lint rule, test, or script) and link the old item to it (`encode-lessons-in-structure`). The build skill does the same for a recurring blocking finding.
