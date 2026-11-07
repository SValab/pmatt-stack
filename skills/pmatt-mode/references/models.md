# Models by role

Each Agent call passes `model` and `effort` from the row for its role. Edit a row to change that role for every later run. Under `pmatt-mode`, a row here wins over the model that a routed skill names. Outside `pmatt-mode`, each skill keeps its own choice.

`model` takes `opus` or `sonnet`. `effort` takes `max`, `xhigh`, `high`, `medium`, or `low`, from highest to lowest. The router's [Subagents](../SKILL.md#subagents) section says when to move the effort up or down from the row.

## Code delegates

| Role | Model | Effort | Used by |
|---|---|---|---|
| feature, refactoring | `sonnet` | `high` | Feature and Refactoring delegates |
| bug-fix | `sonnet` | `high` | Bug fix delegate |
| perf-issue | `sonnet` | `high` | Perf issue delegate |
| hillclimb | `sonnet` | `high` | One attempt per Hillclimb iteration |
| hardest tasks | `opus` | `xhigh` | Cross-cutting design, concurrency, subtle algorithms, in any playbook |
| mechanical edits | `sonnet` | `medium` | Renames, codemod follow-ups, edits with no judgment in them |
| PR owner | `opus` | `high` | One owner per PR in Autopilot-full and Autopilot-stack |

## Judgment and prose

| Role | Model | Effort | Used by |
|---|---|---|---|
| judgment and prose | `opus` | `high` | Plans, reviews, summaries, PR bodies, any call on vague intent |
| artifact reducer | `sonnet` | `high` | Parsing a profile, trace, heap snapshot, or long transcript down to a finding |

## Routed skills

| Role | Model | Effort | Used by |
|---|---|---|---|
| how explorer | `sonnet` | `high` | **how** |
| how explainer | `opus` | `high` | **how** |
| why investigators | `sonnet` | `high` | **why** |
| why synthesizer | `opus` | `xhigh` | **why** |
| architect runners | `opus` `high`, `sonnet` `high` | | **architect**, one runner per entry |
| arena runners | `sonnet` | `high` | **arena**, one runner per constraint |
| arena judge | `opus` | `xhigh` | **arena** |
| swarm workers | `sonnet` | `high` | **swarm** |
| interrogate panel | `opus` `high`, `sonnet` `high` | | **interrogate**, one reviewer per entry |
| trail reviewer | `opus` | `high` | **show-me-your-work** |
| retro reviewers | `opus` `high` (Judgment, Divergent), `sonnet` `high` (Tooling) | | `retro` lens reviewers |
| retro synthesizer | `opus` | `high` | `retro` |

## Verification and evals

| Role | Model | Effort | Used by |
|---|---|---|---|
| verifiers | `sonnet` | `high` | Shipping verifier per PR, Autopilot swarm lanes, live checks |
| eval candidates | `sonnet` `high`, `opus` `high` | | Eval playbook, one candidate per entry |
| eval judge | `opus` | `xhigh` | Eval playbook |

## Panels are one model family

Every panel here (architect runners, arena, interrogate, eval, verifiers) runs on one model family. A panel gets its diversity from two choices instead of from vendors:

- **Constraint.** Give each member a different constraint, lens, or starting point, such as "minimize new types" against "optimize for the call site".
- **Tier.** Mix `opus` and `sonnet` in a role whose Model cell lists several entries. Run a judge or verifier on a different tier or effort from the authors it checks.

Say in the report that the panel was one family and which constraint and tier each member had. Agreement across one family is weaker evidence than agreement across vendors, so give it less weight.
