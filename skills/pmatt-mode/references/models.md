# Models by role

Each Agent call passes `model` and `effort` from the row for its role. Edit a row to change that role for every later run. Under `pmatt-mode`, a row here wins over the model that a routed skill names. Outside `pmatt-mode`, each skill keeps its own choice.

`model` takes `opus` or `sonnet`. `effort` takes `xhigh`, `high`, `medium`, or `low`, from highest to lowest. No role runs above `xhigh`. The router's [Subagents](../SKILL.md#subagents) section says when to move the effort up or down from the row.

## Code, prose, and judgment

| Role | Model | Effort | Used by |
|---|---|---|---|
| feature, refactoring | `opus` | `xhigh` | Feature and Refactoring delegates |
| bug-fix | `opus` | `xhigh` | Bug fix delegate |
| perf-issue | `opus` | `xhigh` | Perf issue delegate |
| hillclimb | `opus` | `xhigh` | One attempt per Hillclimb iteration |
| PR owner | `opus` | `xhigh` | One owner per PR in Autopilot-full and Autopilot-stack |
| judgment and prose | `opus` | `xhigh` | Plans, reviews, summaries, PR bodies, any call on vague intent |
| artifact reducer | `opus` | `xhigh` | Parsing a profile, trace, heap snapshot, or long transcript down to a finding |
| mechanical edits | `opus` | `high` | Renames, codemod follow-ups, edits with no judgment in them, and workers fanned out in one message |

## Routed skills

| Role | Model | Effort | Used by |
|---|---|---|---|
| how explainer | `opus` | `xhigh` | **how** |
| architect runners | `opus` `high`, `sonnet` `high` | | **architect**, one runner per entry |
| arena runners | `sonnet` | `high` | **arena**, one runner per constraint |
| arena judge | `opus` | `high` | **arena** |
| interrogate panel | `opus` `high`, `sonnet` `high` | | **interrogate**, one reviewer per entry |
| trail reviewer | `opus` | `high` | **show-me-your-work** |

## Verification and evals

| Role | Model | Effort | Used by |
|---|---|---|---|
| verifiers | `opus` | `high` | Shipping verifier per PR, Autopilot verifier lanes, live checks |
| eval candidates | `sonnet` `high`, `opus` `high` | | Eval playbook, one candidate per entry |
| eval dispatcher | `opus` | `medium` | An eval agent that only dispatches, polls, or packs results |
| eval judge | `opus` | `xhigh` | Eval playbook |

## Panels are one model family

Every panel here (architect runners, arena, interrogate, eval, verifiers) runs on one model family. A panel gets its diversity from two choices instead of from vendors:

- **Constraint.** Give each member a different constraint, lens, or starting point, such as "minimize new types" against "optimize for the call site".
- **Tier.** Mix `opus` and `sonnet` in a role whose Model cell lists several entries. Run a judge or verifier on a different tier or effort from the authors it checks.

Say in the report that the panel was one family and which constraint and tier each member had. Agreement across one family is weaker evidence than agreement across vendors, so give it less weight.
