---
name: architect
description: "Designs a change before code: traces the systems it touches, sketches two shapes for its modules and interfaces, and holds the implementation to the one it picks. Use when non-trivial new code would set a shape that is costly to change, or when the user asks to architect a change."
---

# Architect

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

Call the Skill tool with `pmatt-stack:codebase-design` next. This skill uses its terms: **module**, **interface**, **depth**, **seam**, **locality**, and the **deletion test**.

1. **Ground.** Before writing code, trace every system the change touches. Naming a file isn't grounding. If the design moves ownership or a seam, run the `why` skill on the existing shape so its rationale becomes a constraint. Skip this step only for greenfield work with no surrounding system.
2. **Sketch two shapes.** Write the caller's usage first, then derive the types, signatures, and modules from it, with `not implemented` bodies. Sketch at least two structurally different shapes, each under one constraint from `codebase-design`'s `DESIGN-IT-TWICE.md`: minimize the interface, maximize flexibility, optimize for the most common caller, or put ports and adapters at the seam. For a large or contested design, run the `arena` skill instead of sketching alone. Take its runners from the `architect runners` role in `../pmatt-mode/references/models.md`, relative to this skill's base directory.
3. **Pick.** Choose the shape where each piece of state has one owner, each task has one way to do it, and callers need to know least. Run the deletion test on each module: one whose deletion makes complexity vanish is a pass-through. Assume the next contributor sees only the files it opened and copies the nearest example. Prefer the shape where a change that looks right from one file is right for the whole repo. Write a short rationale beside the sketch: the usage, the shapes, and why the pick won.
4. **Agree on one-way doors.** A one-way door is a decision costly to reverse once code or data depends on it, such as a public interface other teams call, a stored schema, a wire format, or a seam other modules will be written against. When the design has one, or the user asks for a checkpoint, show the user the design and its one-way doors and wait for sign-off. Otherwise go on. The sketch may ship as its own commit, per the scaffold-first mode of `foundational-thinking` in the `principles` skill.
5. **Implement against the sketch.** The sketch is the contract. When a function needs something the sketch didn't anticipate, surface it: the sketch was wrong, a requirement was missed, or the implementation is overreaching.
6. **Redesign instead of patching when workarounds repeat.** When any of these recurs, the shape is wrong: the same workaround across unrelated code, special-case branches for unrelated edge cases, escape hatches (`any`, casts, optional fields always set), a lock the sketch said was not needed, or callers that must know the module's internal rules. Read `redesign-from-first-principles` in the `principles` skill, make the new sketch smaller than the old one, and return to step 2.
