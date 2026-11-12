---
name: interrogate
description: "Adversarial review: subagents try to break a change or design, and only findings a run proves survive. Use when the user asks to interrogate, challenge, stress-test, or tear apart a change or design, or to find its blind spots."
---

# Interrogate

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

Adversaries try to break a change or a design. A finding survives only when a run proves it. Report the findings. Do not apply fixes.

## Frame

The scope is what the user names. Otherwise it is the branch diff from its merge base with the base branch, through the working tree. Restate the intent in your own words: the goal, the problem the change solves, and what must stay true. Take the intent from the user's message, the commits, and the PR description. Ask the user when the intent is unclear.

## Fan out

From the `arena` skill, run steps 3 and 4 of Phase A and all of Phase B, with these changes:

- Read the `interrogate panel` role in `../pmatt-mode/references/models.md` from this skill's base directory, in place of the `arena runners` role. When that role is missing, run three adversaries: one on `opus` at `xhigh` effort and two on `sonnet` at `high` effort.
- The panel is one model family, so vary each adversary's constraint and tier in place of its vendor. Give each adversary one attack angle as its constraint, and keep at least one adversary on a different tier from the rest. Pick the angles that fit the scope, from this partial list or beyond it:
  - Inputs: edge values, empty and huge inputs, malformed data, and the cases the tests skip.
  - Ordering: concurrency, retries, teardown, and what runs twice or stops halfway.
  - Contracts: the callers, stored data, wire formats, and flags the change reaches.
  - Failure paths: errors, timeouts, partial writes, and what the change does when a dependency fails.
- Each worktree branches from the default branch. Name the branch under review in the brief. Tell each adversary to check out that branch first. If the scope has uncommitted changes, write them to `.scratch/interrogate-<slug>.patch` in the repo. Tell each adversary to run `git apply` on the patch's absolute path.
- Spawn each adversary with `subagent_type: "pmatt-stack:pmatt-agent"`, because each adversary writes repro code in its own worktree. In place of the arena task and rationale, give each adversary the scope, the intent, its attack angle, and this brief:

> Break this change. Prove each finding with a run against the real code, such as a failing test, a repro script, or command output that shows the wrong behavior. For a design or plan, run a prototype or probe the current tree. Keep repros in your own worktree. Report each finding with a title, the exact command, the output it printed, and the output the intent requires. Leave out anything you did not run. That covers style, naming, structure, and risks that need a future change to matter. No findings is a valid result.

## Verify

Verify each finding per arena Phase F by rerunning its command. Keep a finding when the output shows the failure and the failure breaks the intent. Drop the rest. Merge findings that share a root cause.

Skip arena Phases C, D, and E. Adversaries find different failures, so the verdict keeps every verified finding, not one adversary's list.

## Output

- **Intent**: the restatement.
- **Panel**: each adversary's attack angle, model, and effort. Say that the panel was one model family.
- **Findings**: for each verified finding, the command, its output, how it breaks the intent, and the adversaries that found it. Say "no verified findings" when none survive.
- **Dropped**: for each adversary, the count of dropped findings and why.
