# Minimize Reader Load

Maintainability is the work a reader must do to understand code. Track two axes: **layers to trace** (indirections between the question and the answer) and **state to hold** (hidden or mutable context the reader must keep in their head). LOC, cyclomatic complexity, and "clean architecture" are proxies. Reader load is the thing that matters. The two axes are independent. A flat file with 50 globals can be as hard to reason about as a 6-layer adapter stack. Guard both. This is the human analog of [Guard the Context Window](guard-the-context-window.md). Working memory is finite for readers too.

The terms module, interface, seam, adapter, and depth are the ones the `codebase-design` skill defines.

- **Collapse layers** that cost more than they save: wrappers with one caller, a seam with only one adapter (a hypothetical seam, not a real one), speculative indirection that was never needed. Run the deletion test: if deleting the layer makes complexity vanish, it was a pass-through. Inline it.
- **Make adjacent layers change the abstraction.** A layer that repeats the same methods and arguments adds reader load without compression. Collapse pass-through layers.
- **Demand interface compression.** A shallow module, whose broad interface hides little complexity, makes readers learn both the interface and the implementation. Prefer deep modules, whose interfaces hide meaningful decisions.
- **Shrink state scope:** prefer pure functions (returns over mutations), locals over fields, fields over module state, and module state over globals. Derive instead of sync.
- **Name the invariant at the interface,** not in every caller, so the reader learns it once.
- Before adding a layer or a piece of state, ask: does it reduce reader load elsewhere by at least as much?

**The test:** can a new reader answer "where does X come from?" and "what can change X?" in under 30 seconds? If not, cut layers or cut state.
