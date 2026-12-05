# Minimize Reader Load

Reader load is the work a reader must do to understand code. It has two independent axes: layers to trace between the question and the answer, and hidden or mutable state to hold in their head. Guard both. The `codebase-design` skill defines the terms module, interface, seam, adapter, and depth.

- Collapse layers that only forward: wrappers with one caller, a seam with only one adapter, pass-through methods. Run the deletion test: if deleting the layer makes complexity vanish, inline it. Prefer deep modules, whose interfaces hide meaningful decisions.
- Shrink state scope: returns over mutations, locals over fields, fields over module state, module state over globals. Derive instead of sync.
- Name an invariant once at the interface, not in every caller.

The test: can a new reader answer "where does X come from?" and "what can change X?" in under 30 seconds? If not, cut layers or cut state.
