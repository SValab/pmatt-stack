# Seam Discipline

Place validation, type narrowing, and error handling at the entry seams. Trust internal code unconditionally. Put business logic in pure functions when the pure function keeps locality. The shell is thin and mechanical.

An **entry seam** is a seam where data from outside the system arrives, such as CLI args, config files, environment variables, network requests, external API responses, IPC messages, and database rows. The `codebase-design` skill defines the terms seam, interface, adapter, module, and locality.

**Why:** Scattered validation is noisy, redundant, and gives a false sense of safety. Keep logic out of framework wiring so it can be tested without the framework.

**The pattern:**
- **At entry seams:** validate, return errors, handle defensively.
- **Inside the system:** typed data, error propagation, no re-validation. Trust the types.
- **Across the seam:** the seam's interface exposes domain concepts, not the outside system's private representation. Keep general-purpose mechanism inside the module and special-purpose policy at the seam.
- **One adapter means a hypothetical seam:** wrap a framework or an external service in an adapter only when behaviour varies across the seam, typically between production and test.

**Applications:**

Validation and error handling:
- Validate config at parse time (the entry seam), not inside business logic
- Parse raw data into domain types at the entry seam
- Do not re-export transport, storage, framework, or wire types through the interface
- No redundant nil checks deep in call chains if the entry seam already validated

Code organization:
- Business logic in pure functions with no framework dependencies
- Parse functions: pure transforms from raw bytes to typed state
- Prompt construction: structured state in, string out
- Scoring and assessment: pure transforms from state to results

**Keep locality when you extract.** Extract a pure function only when the pure function keeps locality: the logic and the bugs that matter stay together in one module that callers and tests reach through one interface. Sometimes a pure function is pulled out only for testability, while the bugs that matter sit in how the shell calls it. That extraction adds a layer, and the pure function's tests miss those bugs. In that case, leave the logic in the module and test it through the module's interface.

**The tests:**
- "Is this data crossing an entry seam right now?" If not, validation is redundant.
- "Can this be a pure function that the shell just calls, with the bugs that matter still inside it?" If yes, extract it.
