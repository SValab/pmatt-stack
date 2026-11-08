# Lenses

This file holds extra lenses for the Diverge step of [`idea-refine`](SKILL.md), and one lens for the Converge step. Pick the lens that fits the idea. Each section says when its lens fits.

Adapted from `frameworks.md` in [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills/tree/main/skills/idea-refine). The frames come from [UditAkhourii/adhd](https://github.com/UditAkhourii/adhd/blob/main/skills/adhd/SKILL.md), MIT, copyright 2026 ADHD contributors.

## Frames

Each frame is one branch's lens in the Diverge step. Wild frames push far from the obvious answer, and every Diverge run takes at least one. For a code problem, take four code or design frames and one wild frame.

| Frame | Kind | Vantage |
|---|---|---|
| Hardware engineer | code, wild | Think in latency, memory layout, and timing budgets. Reframe it as a firmware problem. |
| Regulator | design | Audit for compliance and failure. What must be provable, traceable, or refusable? |
| Ten-year-old | wild | Has never seen software, so tries naive approaches that ignore convention. |
| Hostile competitor | code, design | Exploit or sabotage the obvious solution, then invert each attack into an idea. |
| Biology | code, wild | Force a mechanism from biology onto it: immune systems, evolution, cell signalling. |
| Logistics | code, design | Apply queues, batching, just-in-time, hub-and-spoke, or returns literally. |
| Game design | design | Loops, rewards, friction, and save states, with the user as the player. |
| Markets | design, wild | Auctions, futures, and clearing houses for the problem. |
| Inversion | code, design | Brainstorm how to guarantee failure, then negate each answer. |
| $0 and one hour | code | No money, no team. The crudest version that still does the load-bearing thing. |
| Infinite budget, ten years | design, wild | Build the maximal version, with no limit on money or time. |
| Remove the load-bearing assumption | code, design, wild | Name what everyone treats as fixed (the framework, the database, request and response), then remove it. |
| Speedrunner | code, wild | Skips, glitches, and shortcuts: the abusive but legal path. |
| Ant colony | code, wild | No central planner. Many simple agents with local rules. |
| 3am on-call | code, design | Woken when it breaks. What design would never page you? |

## SCAMPER

Fits an idea that changes something that already exists. It fits a greenfield idea poorly. Apply one operation per direction:

- **Substitute**: swap a component, the audience, or the business model.
- **Combine**: merge it with another product or idea.
- **Adapt**: borrow what another industry or period already does.
- **Modify**: make one feature ten times bigger or ten times smaller.
- **Put to other uses**: give it to a different person or a different problem.
- **Eliminate**: remove a feature, the configuration, or half the steps.
- **Reverse**: run the steps in the opposite order, or move the work from the system to the user.

## Reframing the "How might we…" sentence

Fits a user who is fixed on one solution. Write the sentence several ways, because each framing opens different directions. The form is "How might we [outcome] for [person] without [constraint]?"

A good sentence is narrow enough to act on, leaves the solution open, and holds a constraint. "How might we help new users find relevant content in their first five minutes" is good. "How might we make users happy" is too broad. "How might we build a chatbot for support" names the solution.

## First principles

Fits an idea where every direction is a small improvement on what exists.

1. List what is known to be true.
2. List every assumption, including the obvious ones.
3. For each assumption, ask whether it is a real limit or a habit.
4. Build a direction from the true statements alone.

## Jobs to be done

Fits an idea where you doubt the problem is the right one. State the job as "When I [situation], I want to [motivation], so I can [outcome]." Name three jobs:

- **Functional**: the task the person wants finished.
- **Emotional**: how the person wants to feel.
- **Social**: how the person wants others to see them.

The competitor is whatever the person uses for the job today, often a product in another category.

## Imposed constraint

Fits an idea that has grown too large or too vague. Add one constraint and build the direction that survives it:

- One day to build it.
- One feature.
- The obvious technology is unavailable.
- Free forever.
- A user who has never used a computer.
- Ten users, then a billion users.

## Analogy

Fits an idea whose directions all resemble the obvious approach. Ask which industry, product, natural system, or historical case solved a problem with the same structure. Match the structure. "Uber for X" matches the surface. "A two-sided market that solves a trust problem between strangers" matches the structure.

## Pre-mortem

Fits the Converge step, for a direction the user likes and nobody has tested.

1. Assume the direction shipped twelve months ago and failed.
2. List every plausible cause: technical, market, team, and timing.
3. Mark each cause as preventable or as a reason to change the direction.
4. For each cause the user will not accept, write a bet.
