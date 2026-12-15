---
name: defining-problems
description: Interviews the user about a problem, before any solution, until they confirm a problem statement backed by evidence. Use when the user asks what problem some work solves, or asks to define or frame a problem.
---

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

Ask "what problem are we solving?" and keep asking until two people would build toward the same outcome. The interview stays in the **problem space** and ends in a problem statement the user confirms. Solutions wait for whatever runs next.

Call the Skill tool with `pmatt-stack:grilling` first. It supplies the rounds, the frontier, the question format, and the classifier that sorts each question into fact, experiment, or decision. This skill narrows grilling in three ways:

- The design tree holds the problem's elements, listed under [What a defined problem settles](#what-a-defined-problem-settles), in place of design decisions.
- A measurement that settles the current state, such as a log count, a query, or a timing, is a fact, even when you must run something to get it. Settle it as grilling settles any fact, rather than routing it to `prototype`.
- The problem belongs to the user, so most questions are Ask. Decide only a scope call you would bet on, such as a non-goal the request already implies.

## Rules

- Keep every question and every recommended answer in the problem space: who, what happens, how often, at what cost. Hold each design, fix, or tool for the Candidate solutions section, even when it looks obvious.
- A **solution-shaped** answer ("we need a cache", "add retries") is a candidate solution. Record it, then ask what would be different for whom if it existed, and what goes wrong today without it.
- Ask "why?" until the problem names people and outcomes, and names no solution. Stop when the next "why?" leaves the user's control or scope.
- Ask for evidence: a measurement, an incident, a user quote, or a count. When the repo, the issue tracker, or a log holds it, look it up before you ask. A claim with no evidence goes under Assumptions.
- Every unknown becomes a question or an entry under Open questions.

## What a defined problem settles

- **Who** has the problem: the people or systems affected, and who is not affected.
- **Current state**: what happens today, observably, and how often.
- **Evidence**: how anyone knows the current state is true.
- **Impact**: what it costs, whom it costs, and why it matters now.
- **Desired state**: what is observably true once the problem is solved, and how to measure it.
- **Constraints and non-goals**: fixed limits, and what is out of scope.
- **Already tried**: earlier attempts, and why they fell short.

## Steps

1. Restate the problem in one or two sentences, and name each candidate solution the request already holds. Done when the user has seen the restatement and the list.
2. Run grilling rounds over the elements above. Done when each element has either an answer or an entry under Open questions, and each answer is backed by evidence or listed under Assumptions.
3. Fill in the template under [Problem statement](#problem-statement) and ask the user to confirm or correct it. Revise until they confirm.
4. Hand the statement on:
   - **Called from another skill**, such as `idea-refine`: return the confirmed statement to that skill and stop.
   - **Standalone**: show the statement and name the next steps the user can choose. `idea-refine` widens the candidate solutions into rival directions. `/pmatt-stack:wayfinder` charts the open questions as decision tickets. `/pmatt-stack:to-spec` takes the statement as its Problem Statement once the decisions are made. Dropping the work is also a valid outcome. When the user wants the statement kept, write it to `.scratch/problem-<slug>.md`.

## Problem statement

Adapt the headings to the problem, but keep every section.

```markdown
## Problem
<One or two sentences: who, what goes wrong, and why it matters. No solution.>

## Current state
## Evidence
## Impact
## Success looks like
## Constraints and non-goals
## Already tried
## Assumptions
## Open questions
## Candidate solutions (not yet evaluated)
```
