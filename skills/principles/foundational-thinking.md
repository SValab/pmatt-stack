# Foundational Thinking

**Structural decisions** protect option value. **Code-level decisions** protect simplicity.

Scaffold first. After you remove dead code, build what helps every later phase (CI, tests, shared types). Keep commits small and single-purpose.

Each increment should land a coherent module or deepen one that exists. Do not spread a new capability across callers as special-case coordination.

The data shape belongs to [Model in Data](model-in-data.md). What concurrent actors share belongs to [Separate Before Serializing Shared State](separate-before-serializing-shared-state.md).
