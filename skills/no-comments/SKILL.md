---
name: no-comments
description: "Strips comments from a diff with the comment-sicko agent and fixes the code the comments excused. Use when the user asks to strip or audit comments, before a commit, or before a review."
---

# No comments

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

List the added comments with a script. When there are any, spawn Comment Sicko and act on accepted findings.

Defer to Comment Sicko's fresh perspective.

## Scope

Use the caller's files or diff. Otherwise use the current diff against the base branch, default `main`, including the working tree.

## Shortcut markers

A shortcut marker is a one-line comment that records a deliberate shortcut, its ceiling, and the upgrade path, per the `principles` skill's `laziness-protocol`. The ceiling is the point where the shortcut stops being good enough. Legacy `ponytail:` comments are shortcut markers. Every shortcut marker is a keep and never counts as a finding. If Comment Sicko deleted one, restore it. The one exception is a moved marker that steps 4 to 6 made false: step 7 deletes or corrects it.

## Moved comments

A moved comment meets every one of these conditions:

- The scope's diff starts from a commit on the branch that the work started from, such as a version branch or a build branch. That commit holds the comment, beside the code that the comment describes.
- The scope's diff moves the comment and that code together. Both stay the same except for whitespace. When the comment explains a condition, that code is the condition, not the block it guards.
- Everything the comment says is still true after the change.
- The diff adds exactly as many copies of the comment as it removes. When the two counts differ, none of the copies is a moved comment.
- The comment is not a lint or type suppression. Step 3 audits every suppression.

When the scope has no diff, or you are not sure that a comment meets a condition, the comment is not a moved comment.

The change did not write a moved comment, so a moved comment is a keep and never counts as a finding, even when step 3 or step 6 would delete it. If Comment Sicko deleted one, restore it. When Comment Sicko refutes a moved comment that still meets every condition, leave the comment in place and report what Comment Sicko said.

## Steps

1. When the scope is a diff, run `node <this skill's base directory>/scripts/added-comments.mjs <base>` from the repo. It prints each comment line added since the base, in the diff and in untracked files, and skips Markdown and other prose files. When it prints nothing, report zero comments to strip and stop. Otherwise compare each listed line with the lines that the diff removes, and check each match against every condition for a moved comment. If every listed line is a moved comment, report zero comments to strip, name the moved comments, and stop.
2. Spawn the Agent tool with `subagent_type: "pmatt-stack:comment-sicko"`. Pass the scope and the script's list. Name each moved comment by file and line, and say that the moved comments are outside the scope. Do not restate its rules.
3. Inspect its report and diff. Reject application-code edits, scope escapes, exception-protected deletions, misstated `MUST KILL` reasons, and flags that treat kept intentional code as guilty. Reshape flags on our-code surprises stay actionable. Do not restore those comments. A keep survives only with proof it is about something we cannot change, or when it is a shortcut marker or a moved comment. Audit missed scoped lint and TypeScript suppressions. Correctness or safety suppressions stay actionable `MUST KILL`s. Restore deletions only with exact exceptions and scoped proof. Before accepting thin `IMPORTANT` or `do not remove` kills or keeps, trace their symbol or run the `why` skill on it. If a kill is ambiguous, do not restore. If a keep that is neither a shortcut marker nor a moved comment is refuted or still ambiguous, delete it. Revert and rerun one rejected report with the failure named. Reject a second, report it open, and fail this skill.
4. Fix trivial accepted flags directly by deleting a dead path, dropping a parameter, or using the real API. If any fix needs a shape, run the `architect` skill once for the accepted set and surrounding code. Stop at the sketch. Architect shapes. Step 5 implements.
5. Implement the smallest root-cause fix in scope. Remove every named workaround. If the root cause is out of scope, land the smallest in-scope fix and report the rest open. The `principles` skill's `fix-root-causes` and `redesign-from-first-principles` guide intent only. Neither authorizes widening the fence nor fixing instances outside it. Never bolt on symptom guards.
6. Constraint comments say `do not remove`, `do not change wording`, or `talk to X before changing`. Leave keeps about things we cannot change. Offer the cheapest in-scope type, runtime, test, or CI lint, and wait for the user's approval. A headless run does not stop for this offer, because the deletion is reversible and the report carries the offer. A headless run encodes only when the caller's prompt approves encodings in advance. If approved, encode then delete. Otherwise delete, report the constraint open, and sketch out-of-scope work.
7. Check each remaining moved comment against every condition again, because steps 4 to 6 can change the code that the comment describes. If steps 4 to 6 made a comment false, delete that comment. For a moved shortcut marker, these rules win over its keep:
   - When steps 4 to 6 removed the marker's shortcut, the marker is false. Delete it.
   - When the shortcut remains but its ceiling or upgrade path changed, correct the marker to match the code.
   - Leave every other marker as it is.

   If a comment fails any other condition, leave the comment in place and report the condition as open work.
8. Report the deletion count, moved comments, refuted moved comments, deleted and corrected shortcut markers, restored comments, reruns, architect sketch, fixes, encoding offers, encodings, unenforced constraints, and other open work.
