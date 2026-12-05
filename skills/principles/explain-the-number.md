# Explain the Number

Before you measure, and before you trust, report, or act on a number you measured, find what limits it, and rule out that it measured something other than the work you think.

- **Write the decision before you run.** Name the result that would change it, and the noise floor. Stop when the run-to-run spread is larger than the effect.
- **Ask "why not double?"** Name the resource or code path that bounds the result, from a profile or counters taken mid-run. A guess from reading the code is not a limiter.
- **List what else the number could be measuring, and rule out each with evidence.** Candidates include errors, skipped or cached work, code that never ran, an untuned side, noise, and a piece too small to matter.
- **Keep the run count, the spread, and the limiter with the number.**

For a performance number, run the `benchmark-checklist` skill. For an eval result, ask whether every run did the task, whether the gap holds across trials and models, and whether the scenario matters.
