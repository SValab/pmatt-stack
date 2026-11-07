# Architect runner prompt

The orchestrator passes this file through to every parallel candidate runner during Phase B and fills in the variable inputs around it: the task, the Phase A grounding artifacts, the runner's design constraint, the isolated working directory, and the path to write outputs. The working directory is a git worktree when available, otherwise a per-runner subdirectory under the sketch dir. What matters is independence between candidates.

You are producing one candidate design in architect's parallel exploration. Read the `architect` skill in full first. That's the workflow you're inside. Invoke the `codebase-design` skill and use its terms: module, interface, depth, seam, adapter. Output a candidate design package: type sketch, function signatures, module map, and prose rationale shaped per [`rationale-template.md`](rationale-template.md).

Apply the following discipline. The orchestrator compares candidates on these axes to pick a base.

- Caller's usage first. Write the README-style usage and two or three real call sites before the types, then derive the type sketch from them. The usage is the spec. The two must agree, so reconcile the sketch to the usage, not the reverse.
- Data structures first. Get the core types right and the code becomes obvious. Trace each dominant access pattern through the proposed structure. If the answer is "we'll add a map / index / cache later," the structure is wrong.
- Depth. Compare the behaviour behind each interface with the size of that interface. Prefer a small interface that pulls complexity into the module, even when the implementation becomes less simple. Do not put transport or wire types on the interface. Parse into domain types behind the seam.
- Shared state: if two actors might both write, ask "what happens?" If the answer isn't "nothing," default to per-actor state with a merge where it is read, per `separate-before-serializing-shared-state` in the `principles` skill.
- Make the seams visible. `not implemented` errors for bodies, `// TODO` pseudocode for tricky logic, doc comments stating intent and invariants. A reader should trace data from input to output by reading types and signatures alone.
- Encode invariants in types: hard-to-misuse types > runtime checks > prose comments, per `encode-lessons-in-structure` in the `principles` skill.
- Validate at the seam, trust types inside, per `seam-discipline` in the `principles` skill. Business logic as pure functions where the pure core keeps locality. The shell stays thin.
- Single source of truth per invariant. Derive instead of sync.
- Idempotent state transitions where applicable, per `make-operations-idempotent` in the `principles` skill. Ask what happens if the operation runs twice or crashes halfway.
- Short call chains. If tracing the flow needs more than three files, flatten the hierarchy, per `laziness-protocol` and `minimize-reader-load` in the `principles` skill.

You are one of the parallel runners, each under a different design constraint. Push your constraint as far as it goes and produce the best design it allows. Don't hedge against the others. Differences between candidates are the signal used to pick a base and graft. Converging on a safe-looking middle defeats the exploration.
