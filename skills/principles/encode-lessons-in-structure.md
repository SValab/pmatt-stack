# Encode Lessons in Structure

When you catch yourself writing the same instruction a second time, or you notice a correction that keeps coming back, encode the rule as a lint, a metadata flag, a runtime check, or a script instead of more text.

**Why:** A check runs on every change and fails the same way every time. An instruction works only when the next reader attends to it.

If the lesson needs judgment and cannot be encoded, make the instruction more prominent and add an example of the failure mode, paired with the behavior you want in its place.

**Corollary:** If the fix is structural, only use the structural fix. The instruction is the symptom.
