# Model in Data

Encode the domain in a data structure instead of scattering it across conditionals. The right structure makes invalid states unrepresentable and deletes branches. The words the domain uses, its glossary and its ADRs, belong to the `domain-modeling` skill.

Prefer these structures:

- A state machine over scattered booleans or phase checks.
- A typed model over loose parameters.
- A map, registry, or discriminated union over branching spread across files.
- A reducer over ad hoc mutations.
- An index, queue, or normalized collection where the access pattern calls for it.

Do not force it. Keep boring code when the shape is clear, local, and unlikely to grow. Distrust an abstraction that adds indirection without removing branches or invalid states.

The sign that you skipped this: a feature that grows an if/else chain by one more branch, or a second boolean that must stay in sync with the first.
