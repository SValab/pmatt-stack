# Seam Discipline

Validate, narrow types, and handle errors at an entry seam, where outside data arrives (for example CLI args, config files, environment variables, network requests, external API responses, database rows). Inside, trust the types: no re-validation and no redundant nil checks. Parse raw data into domain types at the entry seam. The `codebase-design` skill defines seam, interface, adapter, module, and locality.

- The seam's interface exposes domain concepts. Keep transport, storage, framework, and wire types out of it.
- One adapter means a hypothetical seam. Wrap a framework or an external service in an adapter only when behaviour varies across the seam, typically between production and test.
- Business logic lives in pure functions with no framework dependencies, and the shell that calls them is thin. Extract a pure function only when it keeps locality: the bugs that matter stay inside it, reached through one interface. When the bugs sit in how the shell calls it, leave the logic in the module and test it through the module's interface.

Apply two tests. Is this data crossing an entry seam right now? If not, the validation is redundant. Can this be a pure function the shell just calls, with the bugs that matter still inside it? If yes, extract it.
