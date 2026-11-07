---
name: skill-descriptions
description: Rules for the description line in a skill's frontmatter. Use when you create a skill, or write, edit, or review a skill's description.
---

# Skill descriptions

The description is the only part of a skill that stays in the agent's context. The agent reads it to decide whether to load the skill, so with a weak description the agent loads the skill at the wrong times.

## Steps

1. Invoke `writing-for-agents`.
2. Read the skill's body, and the project's glossary if it has one.
3. Write or check the description against every rule below.
4. Find every copy of the skill, such as the copy in its source repo, and make the same edit in each. For a pmatt-stack skill, the source copy is `skills/<name>/SKILL.md` in the pmatt-stack repo; this skill's own source copy is `skills/skill-descriptions`. The step is done when every copy has the same description.

## Rules

- **Model-invoked skill:** write one short clause that says what the skill is. Then list the cases that trigger it after "Use when" or "Use to", one trigger per case.
- **Body content:** keep steps, options, file names, and folder layout in the body.
- **One owner per trigger:** when two skills share a trigger, give it to one of them.
- **Glossary terms:** explain a domain term the way the project's glossary defines it.
- **User-invoked skill:** when only a person or a hook loads the skill, set `disable-model-invocation: true`. Write its description as a one-line summary for the person, with no triggers.

## Example

Before. The middle clauses list options that matter only inside the skill:

> Builds a VB6 project (.vbp) into a DLL or EXE, chooses the output directory, sets its Version Info, and checks that VB6 source compiles. Use when a .vbp must be compiled or a VB6 source edit needs a compile check. Replaces running VB6.EXE directly.

After. One clause says what the skill is, then the triggers follow:

> Builds a VB6 project (.vbp) into a DLL or EXE, or checks that VB6 source compiles. Use whenever a .vbp must be compiled or a VB6 edit needs a compile check, in place of running VB6.EXE directly.
