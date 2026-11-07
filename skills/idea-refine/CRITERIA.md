# Criteria

This file is the full rubric for the Converge step of [`idea-refine`](SKILL.md). Use the parts that apply to the idea.

Adapted from `refinement-criteria.md` in [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills/tree/main/skills/idea-refine).

## Value

Value comes first. A direction with unclear value fails whatever its cost.

A direction the person needs solves a frequent, painful problem. The person describes the problem with feeling, has built a workaround, and would pay. A direction the person only wants gets polite agreement and no change in behaviour.

Ask:

- Which three named people have this problem now?
- What do they do today? The direction must beat that workaround.
- What would make them switch?
- How often does the problem occur? Daily outranks monthly.
- Are users asking for the direction, or do you think they should want it?

These signs show weak value:

- "Everyone could use this." No named person means no clear value.
- "It is like X but better." A small improvement rarely makes anyone switch.
- The problem is painful and rare.

## Cost

Ask:

- Does the core technology exist and work reliably?
- What is the hardest technical problem, and is it a known one?
- Which third parties, APIs, or data sources does it depend on?
- Does it need expertise the team lacks, or regulatory approval?
- Which version reaches a user in days or weeks?

These signs show a high cost:

- A hard research problem must be solved first.
- Several dependencies must all work at once.
- The smallest version still takes months.

## Difference

Ask:

- How would a user describe the direction to a friend?
- What one thing does the direction do that nothing else does?
- Can a competitor copy the direction in a week?
- Do users care about the difference, or do only the builders care?

The kinds of difference follow, strongest first:

1. A new capability: it does what was impossible before.
2. A tenfold improvement on one dimension.
3. A new audience for an existing capability.
4. A new context where existing solutions fail.
5. The same capability with a much simpler experience.
6. The same capability for less money.

## Sorting bets

Sort every bet under a direction into one of three tiers. The tier decides where the bet lands in the Land step:

- **Must be true**: the direction fails if this bet is wrong. The bet becomes a ticket. Example: "Users will share their data with us."
- **Should be true**: the approach changes if this bet is wrong, and the direction survives. The bet becomes a ticket when you can phrase it as a sharp question. Otherwise the bet goes to **Not yet specified**. Example: "Users prefer self-serve to talking to a person."
- **Might be true**: the bet concerns a secondary feature. The feature goes to **Out of scope**. Example: "Users will want to share results with teammates."

## Choosing between directions

|                | Low cost         | High cost      |
| -------------- | ---------------- | -------------- |
| **High value** | Recommend first  | Worth the risk |
| **Low value**  | Only if trivial  | Reject         |

When two directions share a cell, pick the one with the stronger Difference.

## Sizing the Destination

- The Destination serves one job fully.
- The Destination tests the must-be-true bet most likely to be wrong.
- The Destination fits a time box. Ask what you can build and test in a set period.
- Every feature left out goes to **Out of scope** with its reason.
- The Destination feels incomplete. A first version that feels finished to its builder is too large.
