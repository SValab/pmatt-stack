---
name: architect
description: "Designs a change before code: grounds it, sketches its modules and interfaces in parallel, then holds the implementation to the sketch. Use when non-trivial new code would set a shape that is costly to change, or when the user asks to architect a change."
---

# Architect

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

Sketch the modules, their interfaces, and the types behind them, with `not implemented` bodies and pseudocode. Synthesize one design from several candidates, then fill in code against it.

Invoke the `codebase-design` skill first. This skill uses its terms: **module**, **interface**, **depth**, **seam**, **adapter**, **leverage**, **locality**, and the **deletion test**.

## Start

Add one task per phase to the session's task list before starting.

1. Ground
2. Sketch
3. Agree
4. Implement
5. Scrap

## Phase A: Ground the problem

Build a real mental model of every system the new code touches. Run the `how` skill over the relevant subsystems. Naming a file isn't grounding. Produce the architectural explanation `how` prescribes. If the design moves ownership or a seam, also run the `why` skill on the existing shape so the rationale becomes a constraint, not a guess.

Skip Phase A only when the work is genuinely greenfield with no surrounding system to integrate.

## Phase B: Sketch

Run the `arena` skill with the design-sketch task and the Phase A grounding artifacts. Pass `references/runner-prompt.md` as each runner's prompt.

Take the runners from the `architect runners` role in `../pmatt-mode/references/models.md` from this skill's base directory, in place of the `arena runners` role. If `models.md` has no `architect runners` role, use arena's defaults.

Design it twice. Require at least two structurally distinct candidates before synthesis, even when the first looks good enough. Give each runner one of the design constraints in `codebase-design`'s `DESIGN-IT-TWICE.md`: minimize the interface, maximize flexibility, optimize for the most common caller, or put ports and adapters at the seam. Each constraint makes a runner change the whole shape of the design, rather than patch one part of it.

Screen every candidate against [`references/design-red-flags.md`](references/design-red-flags.md) before synthesis. Assume the next contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that compiles. Prefer the design where a change that looks right from one file is right for the whole repo.

Compare viable candidates on depth, locality, and seam placement. Prefer the design that puts more behaviour behind a smaller interface. Run the deletion test on each module in the sketch: if deleting the module makes complexity vanish, the module was a pass-through. A deep module keeps call chains short because it holds the behaviour in one place, rather than spreading it across layers.

Arena returns one synthesized design package. Its synthesis decision fills the rationale's "Synthesis decision" section.

## Phase C: Agree

Sort the design's decisions into one-way and two-way doors. A one-way door is a decision that is costly to reverse once code or data depends on it. Examples are a public interface that other teams call, a stored schema, a wire format, and a seam that other modules will be written against. A two-way door is a decision that is cheap to reverse.

- **Any one-way door:** show the user the synthesized design and its one-way doors. Wait for the user's sign-off before Phase D.
- **Only two-way doors:** proceed to Phase D with the synthesized design, with no checkpoint.
- **The user asks for a checkpoint:** pause even when every door is two-way. For example, the user says "stop and show me before implementing".

The synthesis can ship as its own commit either way, as the "scaffold first" mode of `foundational-thinking` in the `principles` skill. Planned and scoped breakage during fill-in is fine, per `outcome-oriented-execution` in the `principles` skill. For adversarial pressure on the design before implementing, run the `interrogate` skill on the synthesized sketch.

If the user pushes back on the shape (in a checkpoint or after the fact), treat that as Phase A evidence. Re-ground and re-run Phase B before writing more code.

## Phase D: Implement against the sketch

Replace `not implemented` bodies with code, pseudocode with logic. The synthesized sketch is the contract. Deviations from it are signal to surface, not friction to absorb silently. If a function needs a parameter the sketch didn't anticipate, ask whether the sketch was wrong, the requirement was missed, or the implementation is overreaching.

## Phase E: Scrap when the architecture is wrong

If implementation keeps producing friction the sketch can't absorb, throw the sketch out. Don't bolt fixes onto a wrong design, per `redesign-from-first-principles` and `fix-root-causes` in the `principles` skill.

The signal is a *pattern*, not single instances. Tells:

- The same shape of workaround appearing repeatedly across unrelated code.
- Multiple unrelated edge cases that all need special-case branches.
- Types that need escape hatches (`any`, casts, optional fields always set in practice) to compile.
- The "we need a lock" reflex when the sketch said the state wasn't shared.
- Callers that must know the module's internal rules to use it, so the module's interface is larger than its signature.
- Two or more independent Phase D deviations of the same shape across the implementation.

Use judgment. A few edge cases don't condemn an architecture. Some problems are legitimately complex. Complexity in the data is not complexity in the design.

When you scrap:

1. Re-run the `how` skill over what's been built.
2. Redesign as if the new constraints had been day-one assumptions, per `redesign-from-first-principles`.
3. Subtract before adding, per `laziness-protocol` in the `principles` skill. The new sketch should be smaller than the old one before it grows.
4. Return to Phase B and re-run arena.

## Outputs

The caller's usage is written first and the type sketch derived from it. One file with new types and signatures for small changes. Module map plus type definitions for larger work. The rationale ships alongside, shaped per `references/rationale-template.md`, including the usage sketch and the synthesis decision.
