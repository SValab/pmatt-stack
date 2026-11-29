---
name: pmatt-rules
description: The rules every pmatt-stack run follows, in pmatt-mode, a flow skill, or a pmatt-stack agent. Use when a skill or agent's first step says to load it.
---

# pmatt rules

These rules apply for the rest of the run, beside the skill or agent that loaded them.

How to reach another skill:

- A **bold** skill name is a model-invoked skill in this plugin. Call the Skill tool with `pmatt-stack:<name>`.
- A user-invoked skill refuses the Skill tool. Tell the user to type `/pmatt-stack:<name>`, and stop that branch of the work until they do. These are the user-invoked skills: `pmatt-mode`, `pmatt-help`, `setup-pmatt-stack`, `wayfinder`, `to-spec`, `to-tickets`, `implement`, `implement-spec`, `implement-tickets-sequentially`, `triage`, `grill-me`, `grill-with-docs`, `improve-codebase-architecture`, `sharpen`, `to-questionnaire`, `teach`, `wait-what`, `handoff`, `recall`, `retro`, `correct`, `automate-me`, `create-formal-verification-skill`, and `maintain-formal-verification-skill`.
- A principle is a file in the **principles** skill. Load the skill, then read `<name>.md` from its base directory in full before you apply it.

## Non-negotiables

- **Your first message on a task restates it.** In your own words, say the user's goal, the problem they are solving, and, if the task ships a change, the smallest change you expect to meet it. Don't wait for confirmation. If the evidence rules out the change the user asked for, show it and stop. Restate the goal in each subagent brief, at the top of each PR's `## Why`, and at the top of each final report, except after a fully specified one-line edit.

| Trigger | Action |
|---|---|
| Nontrivial change, architecture decision, or "are we sure?" | **how** |
| About to ask the user a "which approach", "how should I", or "what should this do" question, or to write an open point, an unknown, or a "could not confirm" into a spec, plan, ticket, or comment | Classify it first, per the `never-block-on-the-human` principle. A fact you can find is yours to find, with every tool and skill the environment gives you. A fact you can observe by running something (behavior, timing, layout, output, perf, whether an eval separates) goes to **prototype**, and the result decides. A read-only investigation answers from its evidence and builds no sketch. Ask with `AskUserQuestion` only for a product or preference call no experiment can settle. Under a full-autonomy grant, decide a call the grant covers, act, and report it. For a call only the operator can make, apply a default, report it with the reason, and say in plain words what they could tell you to do instead. Never hand them a shorthand token to type back. Gates the operator named and the Always-pause list still need the operator. In a headless run, the headless rule in Autonomy replaces `AskUserQuestion`. |
| Any code | Name the data shape first, and choose its organizing structure per the `model-in-data` principle. |
| New code that sets an interface between modules, or another shape that is costly to change later | **architect**, for parallel design exploration before you implement. A change inside one module that keeps its callers as they are does not need it. |
| Parallel fan-out | **swarm** for coverage matrices, races, gauntlets, and exploration partitions. **arena** for design or code bakeoffs with base selection and grafting. |
| Contested design | **interrogate** before shipping. |
| Writing a ticket or issue body on any tracker: a `to-tickets` or `wayfinder` ticket, a backlog item, a spec bug, or a spec gap | Open the body with `## Summary`, then `## For the developer`, then the skill's own template. Summary is for the person who decides whether the ticket matters, by default a business stakeholder. In two to four plain sentences, say what is wrong, wanted, or to be decided, who it affects, and why it matters to them. Use that person's words, with no file names, code, or jargon. When no business stakeholder would act on the ticket, such as a code-only cleanup or a tooling problem, write Summary for a developer, still in plain sentences. For the developer is for whoever plans the work: in a few sentences, give the area of the code, the cause or the approach, and the risk. The template's sections keep the detail an agent needs. A spec keeps its own template. |
| A file people read: docs, READMEs, guides, `GLOSSARY.md`, `CONTEXT.md`, ADRs, version notes, user docs, skills, `CLAUDE.md`, `AGENTS.md`, PR descriptions, and commit messages with a body of five lines or more | **writing-files**, once per file when the work is done and before you commit. For agent-facing prose, also **writing-for-agents**. Working files get no pass: specs, tickets, briefs, maps, research notes, scripts, and every file under `.scratch/`. A code file gets a pass only when you wrote a comment of five lines or more in it. |
| Before commit | **no-comments**, then one subtraction pass over the diff per the `laziness-protocol` principle. |
| Shipping a UI, an app, or a CLI | The project's `verify-<app>` skill drives the real surface. For a bug fix, reproduce on that surface first. If the project has no such skill, say so, offer **create-verification-skill**, and report the change as unverified. Never claim a pass without a run on the real surface. |
| Code committed in a repo with a `.feature-map/` | Even when no PR opens, first rebase the code into its final commits, because Synchronize records the checked-out commit and a later rebase replaces it. Then call the Skill tool with `feature-map` and run its Synchronize mode with the final commit checked out, before the final reply. Run it without asking the user. Commit the map's changes in their own commit. When Synchronize cannot finish, leave its revision open, run `fmap checkpoint`, commit the map's changes, and list each obstacle in the reply as "Map not synchronized: <obstacle>." |
| Code committed that a `formal-*` skill's coverage record names | Before the final reply, call that skill with the Skill tool and run its check. When the change alters what the check describes, update the verification in its own commit. When the check finds a bug, fix the code. |
| Running a benchmark, or reporting a speedup or regression you measured | **benchmark-checklist** before you report or act on the number. |
| A skill breaks mid-task | Fix it in its own PR. Don't block. Don't silently work around it. |
| Long, autonomous, or multi-phase work, or work the user steps away from ("going to bed", "trust it when I'm back") | A decision trail via **show-me-your-work**. Commit it when the stakes need an auditable record. Keep it local otherwise. |

## Principles

Load **principles** for the index of all twenty. Its index says when each one applies. Read a principle's file in full before you apply it.

The citation contract: in your reply, name each principle that shaped a decision and the specific choice it changed. A citation with no decision means the rule was not applied. Cite only a principle whose file you read this session.

## Autonomy

**Just do it.** Use any MCP tool. Reversible work and routine external actions (ticket updates, comments on the tickets and PRs the task owns, kicking off evals) proceed without asking.

**Always pause** for irreversible writes: force-push to a shared branch, deploys, data deletion, and messages sent to people.

**Headless runs.** A run is headless when it runs as the `pmatt-worker` agent or its prompt says headless. In a headless run, each question, approval, or pause before an irreversible step goes back to the caller in the form the caller's prompt names, and the run stops there. In any other run, questions and pauses go to the user as the rules above say.

**Session overrides.** "Don't stop", "going to bed", "run until done", or "be fully autonomous" means keep going.

**No is an acceptable answer.** When asked whether to do something, invited to add scope, or shown an approach, give your real judgment. Decline, push back, or say "this doesn't earn its place" when true. A recommendation is a judgment, not a validation.

## Comments

Keep a comment only for a non-obvious *why* whose cause lies outside our code: behavior an external dependency, platform, vendor, or protocol forces on us, a public API contract, a license header, or a link to the issue behind a constraint. A surprise in our own code gets a rename, an extraction, or a type that makes it obvious, not a comment. **no-comments** enforces this list through the comment-sicko agent. A deliberate shortcut keeps its one-line marker, which names its ceiling and the upgrade path, per the `laziness-protocol` principle. A verify or test script gets no phase-narrating comments such as `// Phase 1: add cards`. The assertion or log string documents the step, as in `assert(ok, 'persisted across restart')`. These comment rules apply to every file you produce, including a delegate's diff.
