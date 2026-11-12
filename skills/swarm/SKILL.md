---
name: swarm
description: "Fans out parallel workers, drains them, and returns one report. Use when work splits into slices that need coverage, when several workers should race the same brief, or when the user asks to swarm something."
---

# Swarm

## Start

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Add one task per phase to the session's task list before launching anything.

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the swarm must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. Pick the worker model from the `swarm workers` role in `../pmatt-mode/references/models.md` from this skill's base directory. When that role is missing, use `sonnet` at `high` effort. For a model race, name each arm's model and effort up front. Pick each worker's effort for the job.
4. Give each worker its own writable output when it writes. When workers verify or measure commits, each brief names the exact SHAs. A measurement brief also names the method (sample count, what one sample is, order). The worker records both in its result.

## Phase B: Fan out

Spawn all N workers in one message with the Agent tool, `isolation: "worktree"`, and the step 3 model. A worker that edits any file, code or not, gets `subagent_type: "pmatt-stack:pmatt-agent"`.

A worker that only reads and returns its report in chat gets `subagent_type: "general-purpose"`.

Leave out `isolation` only when the worker needs the user's own working tree. The workers run in the background and notify you when they finish.

A worktree branches from the default branch. When a worker must start from another branch or commit, name it in the brief and tell the worker to check it out first.

Every brief stands alone. Include the goal, scope, exact slice or race arm, how to verify, and what to report. Reports use `PASS`, `ISSUES`, or `BLOCKED` with evidence. A worker that can prove a defect reports `ISSUES` and lists every issue it can prove, not only the first.

If a worker drops out, proceed with N-1 and note it.

## Phase C: Aggregate

Read the terminal results. Drop a result that does not record the SHAs and method its brief names, and respawn that worker once. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front. Use first pass, rank all, or best-of. Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
