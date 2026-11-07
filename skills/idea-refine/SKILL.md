---
name: idea-refine
description: Diverge on a raw idea before grilling or wayfinder narrows it. Use when the user brings a vague idea, asks to ideate or widen the options, or a wayfinder map's Notes names this skill.
---

A raw idea arrives with one **direction** already picked. Grilling and wayfinder both converge: they settle the decisions under the idea as given. This skill is the **diverge** step that runs before them. It widens the idea into rival directions, settles one with the user, and returns the result to whichever of the two carries it on.

This skill owns no document. Its output goes into the grilling conversation or onto the wayfinder map.

## Steps

### 1. Frame

Call the Skill tool twice, for `grilling` and `domain-modeling`. Keep this grill narrow: who the idea is for, what success looks like, the real constraints, what has been tried, and why now. Look up prior art in the repo and the issue tracker yourself.

Then restate the idea as one "How might we…" sentence that names the person and their problem.

Done when the user has confirmed that sentence, and the person and the success measure are each stated in it or beside it.

### 2. Diverge

Offer five to seven directions. Take each one from a different lens, and state the reason for it:

- **Inversion**: do the opposite.
- **Constraint removal**: budget, time, or tech stops mattering.
- **Audience shift**: a different person has the problem.
- **Combination**: merge it with an adjacent idea or an existing part of the codebase.
- **Simplification**: the version ten times smaller.
- **Scale**: the version ten times larger.
- **Expert lens**: what a domain expert finds obvious and an outsider misses.

Base each direction on what the repo already holds, and cite the files.

When two directions read alike, or the user is fixed on one solution, read [`LENSES.md`](LENSES.md) for more lenses.

Done when every direction differs from the rest in who it serves or what it gives up, one is smaller than the original idea, and one is a direction the user did not ask for. Then wait for the user to react.

### 3. Converge

Cluster what the user reacted to into two or three rival directions. For each, state:

- **Value**: who gains, how much, and whether they need it or only want it.
- **Cost**: the hardest part.
- **Difference**: why someone leaves what they use today.
- **Bets**: what must be true and is unverified, and what would rule the direction out.

Read [`CRITERIA.md`](CRITERIA.md) for the questions behind each of the four, the tier of each bet, and the rule for choosing between directions.

Say which direction is weak and why. Put the choice to the user as one grilling question with your recommended answer.

Done when the user has picked one direction and every bet under it is written down with its tier.

### 4. Land

Sort the outcome into four parts that a wayfinder map already has:

- **Destination**: the picked direction in one or two lines, sized to the smallest version that tests its riskiest bet.
- **Tickets**: each must-be-true or should-be-true bet you can phrase as a sharp question, typed `research`, `prototype`, or `grilling`.
- **Not yet specified**: each of those bets still too vague to phrase as a question.
- **Out of scope**: the rejected directions, and the features behind the might-be-true bets, each with its reason.

Then land the four parts according to where you were called from:

- **Inside a wayfinder session**: return the four parts to the session. Charting resumes at "Map the frontier". On a ticket, the four parts are the ticket's resolution comment.
- **Standalone, bets still open**: show the four parts in the conversation and ask the user to run `/pmatt-stack:wayfinder` on them. Wayfinder is user-invoked, so the user starts it.
- **Standalone, no bets open**: keep grilling the picked direction until its frontier is empty. A direction with no open bets needs no map.

[`EXAMPLES.md`](EXAMPLES.md) holds one worked session for each of the three.
