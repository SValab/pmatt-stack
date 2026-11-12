---
name: arena
description: "Runs parallel candidates at one task, each under a different constraint, then picks a base and grafts the strongest parts of the others into it. Use when one attempt at a non-trivial artifact would lock in the wrong shape, or when the user asks to arena something."
---

# Arena

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Add one task per phase (Frame, Fan out, Cross-judge, Pick, Graft, Verify) to the session's task list before launching anything.

## Phase A: Frame

Every candidate gets the same task, so the task is the contract. Only the constraint differs.

1. State the artifact each candidate is producing.
2. Derive the rubric, 3-6 concrete gradeable criteria for what success looks like on *this* task. It is the picker's tool in Phase D. Candidates see only the task and their constraint.
3. Pick the runners and their constraints.
   - **Model.** Use the `arena runners` role in `../pmatt-mode/references/models.md` from this skill's base directory. When that role is missing, run two runners on `sonnet` at `high` effort. When the arena covers several design directions, spawn more runners.
   - **Constraint.** Give each runner one different constraint, so the candidates diverge by design and not by chance. One constraint per runner is the DESIGN-IT-TWICE move from the `codebase-design` skill. For an interface, use that skill's four constraints: minimize the interface, maximize flexibility, optimize the most common caller, ports and adapters at the seam. For any other artifact, write constraints that favor different sides of the task's main tradeoff. Examples are the smallest change, the fastest common path, and the easiest code to extend. Name each runner's constraint in its brief.
   - **One family.** Every runner and the judge are Claude models, so the panel is one model family. The constraints and the judge's higher tier in Phase C supply the diversity that a second vendor would otherwise supply.
4. Give each candidate its own output location, per `separate-before-serializing-shared-state` in the `principles` skill. Where possible, use the Agent tool's `isolation: "worktree"`. The worktree branches from the default branch, so name in the brief the branch or commit the runner checks out. Without a worktree, use `.scratch/arena-<slug>/candidate-<n>/` in the repo.

## Phase B: Fan out

Spawn all N runners in one message with the Agent tool and `subagent_type: "pmatt-stack:pmatt-agent"`. Give each runner the task, its constraint, the path to the shared grounding, and its own output path. Tell each runner to produce the artifact and a short rationale that names the alternatives it considered and the ones it rejected. The runners work in the background and notify you when they finish.

If a candidate produces no output, proceed with N-1 and note the dropout.

## Phase C: Cross-judge

Spawn one judge only after all Phase B candidates complete. Give it `subagent_type: "Explore"` and the brief "do not edit files". Use the `arena judge` role in `../pmatt-mode/references/models.md` from this skill's base directory. When that role is missing, run the judge on `opus` at `xhigh` effort, a tier above the runners. After the judge finishes, check `git status` to confirm it edited no files.

The judge is the same model family as the runners and as you, so its independence comes from what it sees. Show it the rubric and the candidates by path label, such as `candidate-1` and `candidate-2`. Leave out which constraint produced which candidate. The judge scores each candidate on each criterion and recommends a base, with its rationale. It runs in parallel with your reading in Phase D.

If the judge fails to run, pick the base alone in Phase D and say so in the synthesis note.

## Phase D: Pick a base

Read every candidate end to end before picking. Score each against the rubric criterion by criterion, not on holistic feel, and compare with the judge when Phase C ran one. Agreement on the base confirms the pick. Disagreement means one of you is biased or the rubric was ambiguous. Read both rationales before deciding.

Pick the base a future maintainer can extend most easily without breaking invariants. When two feel tied, prefer the cleaner seam or the smaller interface, per `laziness-protocol` in the `principles` skill.

## Phase E: Graft

Walk each losing candidate once more for what is worth porting into the base, usually one or two things per candidate, not most of it. Fold each graft in by hand, per `redesign-from-first-principles` in the `principles` skill, so the result stays coherent under one mental model. Don't paste mechanically.

If the candidates converge on one shape despite their different constraints, that is strong agreement. Note it and ship the consensus shape. No graft is needed. If they wildly diverge, Phase A was under-specified. Reframe and re-run rather than averaging the divergence.

## Phase F: Verify

Verify the synthesized artifact like any other output, per `prove-it-works` in the `principles` skill. If verification finds a problem the arena missed, either Phase A was wrong (re-frame and re-run) or a candidate caught it and you missed the graft (go back to Phase E). Don't paper over it.

## Outputs

One synthesized artifact, with a short synthesis note alongside naming the base and why, each runner's constraint and model, the judge's verdict or that Phase C skipped the judge, each graft with its source candidate, what was rejected and why, any convergence or dropouts, and the verification result. Say that the panel was one model family.
