# GLOSSARY.md Format

`GLOSSARY.md` is the canonical language for this teaching workspace. All explainers, exercises, and learning records should adhere to its terminology. Building it is itself part of learning: compressing a concept into a tight definition is evidence the user understands it.

## Structure

The `domain-modeling` skill owns the glossary format, in [`domain-modeling/GLOSSARY-FORMAT.md`](../domain-modeling/GLOSSARY-FORMAT.md). Write the heading, the `## Language` section, and each entry as that file shows. Follow the rules in its `## Rules` section. In a teaching workspace the topic is the context, so name the topic in the heading and keep one `GLOSSARY.md` at the workspace root. Skip that file's `## Single vs multi-context repos` section. Where that file's rules ask for terms specific to the project's context, take terms specific to the topic.

## Teaching rules

These add to the `domain-modeling` rules.

- **Add a term only when the user understands it.** The glossary is a record of compressed knowledge, not a dictionary the user reads to learn. If the user has just been introduced to a concept, wait until they can use it correctly before promoting it here.
- **Use the glossary's own terms inside definitions.** Once a term is in the glossary, prefer it everywhere, including inside other definitions. This is what makes complex terms easier to grasp later.
- **Flag ambiguities explicitly.** If a term is used loosely in the wider field, note the resolution: "In this workspace, 'set' always means a working set; warm-ups are tracked separately."
- **Revise as understanding deepens.** A definition the user wrote in week one may be wrong by week six. Update in place; do not leave stale entries.
