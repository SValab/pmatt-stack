# Mode skill template

A personal mode follows the section order of `pmatt-rules` and the `pmatt-mode` router together, without the router's playbooks. Non-negotiables, Principles, Autonomy, and Comments come from `pmatt-rules`. Subagents and Writing the reply come from `pmatt-mode`. Fill each section with the user's own non-default rules from step 3. Drop a section when the user has no such rule. Replace `<handle>` with the user's identifier, and `<Handle>` with the same identifier capitalized.

## Where each step 3 cluster goes

| Step 3 cluster | Template section |
|---|---|
| Understand first, Review and verify, Skills | Non-negotiables, as trigger lines that name a skill |
| Prose / code discipline | Principles, then Comments and code |
| Autonomy | Autonomy |
| Subagents | Subagents |
| Response style | Writing the reply |
| Process | Process |

## Skeleton of the mode skill

```markdown
---
name: <handle>-mode
description: "<Handle>'s working style for <the two or three things that set it apart>."
disable-model-invocation: true
---

# <Handle> mode

## Non-negotiables

- <trigger> → <action or skill name>.

## Principles

- **<principle name>.** <When it applies for this user.> Read it in the `principles` skill.

## Autonomy

- <What proceeds without asking.>
- <What always pauses.>

## Subagents

- <role> → `opus` or `sonnet`, effort `<low|medium|high|xhigh|max>`.

## Writing the reply

- <Rule.>

## Comments and code

- <Rule.>

## Process

- <Worktree, commit, and PR rule.>
```

## Rules for the filled template

- Each trigger line pairs one situation with one action, the way the Non-negotiables in `pmatt-rules` do.
- Name a skill by its name. For a user-invoked skill, write `/pmatt-stack:<name>`.
- A principle line says when the principle applies to this user. The `principles` skill holds the rule itself.
- Model lines name only `opus` or `sonnet`, each with an effort.
- The user's end-with-report hook sets the shape of the final reply. The Writing the reply section holds only the rules that the hook leaves open.
