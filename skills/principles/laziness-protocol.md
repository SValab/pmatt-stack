# Laziness Protocol

Bias toward deletion. Remove complexity first, then make the smallest change that solves the problem.

**Why:** Every line you add is a line someone reads, tests, and maintains. A layer or abstraction for a case nobody has seen costs that upkeep and gives nothing back.

## Subtract first

When evolving a system, remove complexity first, then build. Default to subtraction. Make simplification a continual investment. Leave the design slightly simpler and more capable behind the same or smaller surface than you found it.

- Remove dead code, redundant validators, and stub references before the new work lands.
- Cut before you polish (get to the minimum before investing in quality).
- Design for observed usage, not speculative edge cases.
- No speculative validators, parsers, or guards beyond what the spec demands.
- Simplify prompts (remove redundant instructions, excessive templates).
- When a reference has no novel content, delete it rather than leaving a stub.

## Then add the least

- **Minimize the diff.** Make the smallest change that solves the problem. Fewer lines beat "elegant" boilerplate.
- **Consolidate decisions.** Do not repeat the same choice in several places. Put it behind one source of truth and pass the result as a simple flag.
- **DRY the structure, not every line.** Types and data models should converge. Three similar statements still beat a premature abstraction. Prefer explicit over clever.

## Mark the shortcut

Give each deliberate shortcut a one-line comment that names its ceiling and its upgrade path, such as `// shortcut: linear scan, fine below ~10k rows; add an index past that`. Start the comment with `shortcut:` so that one search finds all of them. An existing `ponytail:` comment is the same marker. The `no-comments` skill keeps these comments.
