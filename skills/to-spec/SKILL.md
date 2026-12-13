---
name: to-spec
description: Turn the decisions already made in this conversation into a spec and publish it to the issue tracker, with no interview.
disable-model-invocation: true
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Every step below that asks, waits, or confirms follows the headless rule in **pmatt-rules**: return the question to the caller and stop.

This skill takes the current conversation context and codebase understanding and produces a spec. Do NOT interview the user; just synthesize what you already know.

The issue tracker and triage label vocabulary should have been provided to you. If not, tell the user to run `/pmatt-stack:setup-pmatt-stack`. In a headless run, return that instruction to the caller and stop.

## Process

1. Explore the repo to understand the current state of the codebase, if you haven't already. Use the project's domain glossary vocabulary throughout the spec, and respect any ADRs in the area you're touching.

2. Sketch out the seams at which you're going to test the feature. Existing seams should be preferred to new ones. Use the highest seam possible. If new seams are needed, propose them at the highest point you can. The fewer seams across the codebase, the better - the ideal number is one.

   Check with the user that these seams match their expectations.

3. Write the spec using the template below, then publish it to the project issue tracker. Leave the spec without a triage label. `ready-for-agent` marks one ticket an agent can build alone, and an agent that polls for it would try to build the whole spec. `to-tickets` puts the label on each ticket.

4. When the repo has a `.feature-map/`, record the spec's intent in the map, so a stakeholder can compare what is planned with what is built. Call the Skill tool with `feature-map`. List each feature, rule, and outcome the spec adds or changes, in business words. Show the list to the user. A headless run returns the list to the caller and stops here, so it writes nothing to the map and records no `stakeholder_confirmation`. Once the user confirms the list, write it to the map:
   - Find each record with `fmap find`. Create each record the map lacks, and set its `lifecycle.status` to `proposed`.
   - On each rule, set `intended.status` to `approved` and `intended.statement` to what the user confirmed.
   - Back the list with one `stakeholder_confirmation` evidence record. Give each claim the aspect `intended`. In `method`, say that the user confirmed the list, and when. The user's confirmation counts as the stakeholder's. The map takes no evidence from documents, so the spec itself backs no claim.
   - On each outcome whose `result` is `failure`, write the `message` the person will see, or `shown: false` when the screen says nothing. Also write the `next_step` the person takes.
   - Leave `entry_points` out of each proposed feature. A feature with a `ui` entry point needs a workflow with steps, and the build writes both.
   - Run `fmap validate` until it reports no errors, then commit the records.

   The build later moves each record to `active` with evidence of what the code does. Where the code differs from the spec, the map records a discrepancy and keeps both statements.

<spec-template>

## Problem Statement

The problem that the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A LONG, numbered list of user stories. Each user story should be in the format of:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see balance on my accounts, so that I can make better informed decisions about my spending
</user-story-example>

This list of user stories should be extremely extensive and cover all aspects of the feature.

## Implementation Decisions

A list of implementation decisions that were made. This can include:

- The modules that will be built/modified
- The interfaces of those modules that will be modified
- Technical clarifications from the developer
- Architectural decisions
- Schema changes
- API contracts
- Specific interactions

Do NOT include specific file paths or code snippets. They may end up being outdated very quickly.

Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it within the relevant decision and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.

## Testing Decisions

A list of testing decisions that were made. Include:

- A description of what makes a good test (only test external behavior, not implementation details)
- Which modules will be tested, and at which seam each behaviour gets its one test, following the repo's `## Test plan` in `CODING_STANDARDS.md` when it has one
- Which journeys, if any, get an end-to-end test
- Prior art for the tests (i.e. similar types of tests in the codebase)

## Out of Scope

A description of the things that are out of scope for this spec.

## Further Notes

Any further notes about the feature.

</spec-template>
