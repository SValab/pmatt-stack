---
name: no-comments
description: "Strips comments from a diff with the comment-sicko agent and fixes the code the comments excused. Use when the user asks to strip or audit comments, before a commit, or before a review."
---

# No comments

Spawn Comment Sicko. Act on accepted findings.

Defer to Comment Sicko's fresh perspective.

## Scope

Use the caller's files or diff. Otherwise use the current diff against the base branch, default `main`, including the working tree.

## Shortcut markers

A shortcut marker is a one-line comment that records a deliberate shortcut, its ceiling, and the upgrade path, per the `principles` skill's `laziness-protocol`. The ceiling is the point where the shortcut stops being good enough. Legacy `ponytail:` comments are shortcut markers. Every shortcut marker is a keep and never counts as a finding. If Comment Sicko deleted one, restore it.

## Steps

1. Grep the lines the scope adds for the comment syntax of each language in the scope, such as `//`, `#`, `'`, `REM`, `<!--`, or `/*`. If no added line holds a comment marker, report zero comments and stop.
2. Spawn the Agent tool with `subagent_type: "pmatt-stack:comment-sicko"`. Pass the scope. Do not restate its rules.
3. Inspect its report and diff. Reject application-code edits, scope escapes, exception-protected deletions, misstated `MUST KILL` reasons, and flags that treat kept intentional code as guilty. Reshape flags on our-code surprises stay actionable. Do not restore those comments. A keep survives only with proof it is about something we cannot change, or when it is a shortcut marker. Audit missed scoped lint and TypeScript suppressions. Correctness or safety suppressions stay actionable `MUST KILL`s. Restore deletions only with exact exceptions and scoped proof. Before accepting thin `IMPORTANT` or `do not remove` kills or keeps, run the `how` or `why` skill on their symbol. If a kill is ambiguous, do not restore. If a keep is refuted or still ambiguous, delete it. Revert and rerun one rejected report with the failure named. Reject a second, report it open, and fail this skill.
4. Fix trivial accepted flags directly by deleting a dead path, dropping a parameter, or using the real API. If any fix needs a shape, run the `architect` skill once for the accepted set and surrounding code. Stop at the sketch. Architect shapes. Step 5 implements.
5. Implement the smallest root-cause fix in scope. Remove every named workaround. If the root cause is out of scope, land the smallest in-scope fix and report the rest open. The `principles` skill's `fix-root-causes` and `redesign-from-first-principles` guide intent only. Neither authorizes widening the fence nor fixing instances outside it. Never bolt on symptom guards.
6. Constraint comments say `do not remove`, `do not change wording`, or `talk to X before changing`. Leave keeps about things we cannot change. Offer the cheapest in-scope type, runtime, test, or CI lint, and wait for the user's approval. A headless run does not stop for this offer, because the deletion is reversible and the report carries the offer. A headless run encodes only when the caller's prompt approves encodings in advance. If approved, encode then delete. Otherwise delete, report the constraint open, and sketch out-of-scope work.
7. Report the deletion count, restored comments, reruns, architect sketch, fixes, encoding offers, encodings, unenforced constraints, and other open work.
