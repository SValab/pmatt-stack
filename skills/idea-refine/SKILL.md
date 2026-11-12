---
name: idea-refine
description: Diverge on a raw idea before grilling or wayfinder narrows it. Use when the user brings a vague idea, asks to ideate or widen the options, or a wayfinder map's Notes names this skill.
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

A raw idea arrives with one **direction** already picked. Grilling and wayfinder both converge: they settle the decisions under the idea as given. This skill is the **diverge** step that runs before them. It widens the idea into rival directions, settles one with the user, and returns the result to whichever of the two carries it on.

This skill owns no document. Its output goes into the grilling conversation or onto the wayfinder map.

## Steps

### 1. Frame

When the user has already confirmed a problem statement, in this conversation or in `.scratch/problem-<slug>.md`, use it, and call the Skill tool only for `pmatt-stack:domain-modeling`. Otherwise call the Skill tool twice, for `pmatt-stack:defining-problems` and `pmatt-stack:domain-modeling`. Record the user's original idea under Candidate solutions in the problem statement. Look up prior art in the repo and the issue tracker yourself.

Then restate the confirmed problem statement as one "How might we…" sentence that names the person and their problem.

Done when the user has confirmed that sentence, and the person and the success measure are each stated in it or beside it.

### 2. Diverge

Ideas written in one context copy the first idea. So each idea comes from an isolated branch, and a separate critic judges them.

**Pick five lenses.** At least one must be a wild lens from [`LENSES.md`](LENSES.md). The core lenses are:

- **Inversion**: do the opposite.
- **Constraint removal**: budget, time, or tech stops mattering.
- **Audience shift**: a different person has the problem.
- **Combination**: merge it with an adjacent idea or an existing part of the codebase.
- **Simplification**: the version ten times smaller.
- **Scale**: the version ten times larger.
- **Expert lens**: what a domain expert finds obvious and an outsider misses.

**Branch.** In one message, spawn one subagent per lens with the Agent tool, `model: sonnet`. Give each the confirmed "How might we…" sentence, the files from step 1 that bear on it, and one lens. Never give a branch another branch's output. Brief each branch:

> You generate ideas; you do not judge them. Under the lens below, write six short, distinct ideas, one sentence each. The three obvious answers anyone would give are banned. Read the named files, and cite the file each idea builds on, if any. Do not rank or hedge. Reply with only a list: each idea, then one line on why the lens leads to it.

**Critique.** Spawn one more subagent, `model: opus`, with the sentence and every branch's ideas. Brief it to:

- Score each idea 0 to 10 on novelty, viability, and fit. Novelty is the distance from the obvious answer. Viability means the idea could ship in this repo. Fit means it serves the person and the success measure in the sentence.
- Flag each trap with a one-line reason: a hidden cost, a false economy, a design that will not scale, or a premature abstraction.
- Group the ideas into three to six clusters by the angle underneath them.

**Offer.** From the critic's report, offer five to seven directions, at most one per cluster, ranked by 0.35 × novelty + 0.40 × viability + 0.25 × fit. Leave out the traps, but list them with their reasons below the directions. Show each direction's scores and lens. Base each direction on what the repo holds, and cite the files. Mark one non-obvious direction with ★. End with one provocation: the wildest idea that survived, as a question.

When the directions still read alike, or the user is fixed on one solution, read the other lenses in [`LENSES.md`](LENSES.md) and branch again on new lenses.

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
