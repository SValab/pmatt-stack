# Foundational Thinking

**Structural decisions** protect option value. **Code-level decisions** protect simplicity.

**Scaffold first.** If something helps every later phase, do it first. Ask "does every subsequent phase benefit from this existing?" CI, linting, test infrastructure, and shared types are scaffold. Sequence for option value: setup before features, tests before fixes. Keep commits small and single-purpose.

Each increment should land a coherent module or deepen one that exists. Do not spread a new capability across callers as special-case coordination.

The data shape itself belongs to [Model in Data](model-in-data.md). Removing dead weight before you lay foundations belongs to the [Laziness Protocol](laziness-protocol.md). What concurrent actors share belongs to [Separate Before Serializing Shared State](separate-before-serializing-shared-state.md).
