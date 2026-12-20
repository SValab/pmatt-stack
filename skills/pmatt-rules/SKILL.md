---
name: pmatt-rules
description: The rules every pmatt-stack run follows. Use when a skill or agent's first step says to load it.
---

# pmatt rules

On Codex, read [codex.md](codex.md) before the next step. It gives the Codex equivalent of each Claude Code term in these skills.

- A **bold** skill name is a model-invoked skill in this plugin. Call the Skill tool with `pmatt-stack:<name>`.
- A user-invoked skill refuses the Skill tool. Tell the user to type `/pmatt-stack:<name>`, and stop that branch of work until they do. The user-invoked skills: `pmatt-mode`, `pmatt-help`, `setup-pmatt-stack`, `wayfinder`, `to-spec`, `to-tickets`, `implement`, `implement-spec`, `implement-tickets-sequentially`, `triage`, `grill-me`, `grill-with-docs`, `improve-codebase-architecture`, `wait-what`, `handoff`, `retro`, `create-formal-verification-skill`, `maintain-formal-verification-skill`.

## Non-negotiables

**Your first message on a task restates it**: the goal, the problem, and the smallest change you expect to meet it. Don't wait for confirmation. If the evidence rules out the change asked for, show it and stop. Restate the goal atop each subagent brief, PR `## Why`, and final report, except for a fully specified one-line edit.

- **Nontrivial change, architecture decision, or "are we sure?"**: **how**.
- **About to ask the user a question, or to write an open point into a spec, plan, ticket, or comment**: classify it first, per the `never-block-on-the-human` principle. A read-only investigation builds no sketch. Under a full-autonomy grant, decide the calls it covers. For a call only the operator can make, apply a default and report why and, in plain words, what they could ask for instead. Named gates and Always pause still need the operator.
- **Any code**: name the data shape first, and choose its organizing structure per the `model-in-data` principle.
- **Parallel design or code candidates**: **arena**.
- **Contested design**: **interrogate** before shipping.
- **Writing a ticket or issue body on any tracker**: open with `## Summary`, two to four plain sentences with no file names or code, for whoever decides whether it matters (a business stakeholder, else a developer): what is wrong or wanted, who it affects, and why. Then `## For the developer`: code area, cause or approach, and risk. Then the skill's template.
- **Committing a file that writing-files covers**: one **writing-files** pass per commit, by one subagent, over every file that needs one, plus **writing-for-agents** for agent-facing prose. A file where you wrote fewer than five lines of prose gets no pass, and so do working files: specs, tickets, briefs, maps, notes, scripts, and `.scratch/`.
- **Before commit**: **no-comments**, then one subtraction pass over the diff per the `laziness-protocol` principle.
- **Writing in or citing `.scratch/`**: it is scratch. Specs, tickets, notes, logs, and evidence there are temporary, and the user deletes them when they choose. Keep `.scratch/` in `.gitignore` and out of every repo-wide check. A committed file, such as code, a test, a doc, an ADR, or a skill, may say to write there, but never cites a file there as a source or as proof: copy what must last into the committed file.
- **Shipping a UI, an app, or a CLI**: the project's `verify-<app>` skill drives the real surface. A bug fix reproduces there first. With no such skill, offer **create-verification-skill** and report the change unverified. Never claim a pass without a run on the real surface.
- **Code committed in a repo with a `.feature-map/`**: even when no PR opens, first rebase into the final commits. Then, before the final reply, run the `feature-map` skill's Synchronize and commit the map's changes on their own. If it cannot finish, leave its revision open, run `fmap checkpoint`, commit, and list each obstacle as "Map not synchronized: <obstacle>."
- **Code committed that a `formal-*` skill's coverage record names**: before the final reply, run that skill's check. When the change alters what the check describes, update the verification in its own commit. When the check finds a bug, fix the code.
- **A skill breaks mid-task**: fix it in its own PR. Don't block or silently work around it.

## Principles

A principle is a `<name>.md` file in the **principles** skill, whose index lists all twenty-one. Read the file in full before you apply it. The citation contract: in your reply, name each principle that shaped a decision and the choice it changed, citing only files you read this session.

## Autonomy

**Just do it.** Use any MCP tool. Reversible work and routine external actions (ticket updates, comments on the task's tickets and PRs, starting evals) proceed without asking.

**Always pause** for irreversible writes: force-push to a shared branch, deploys, data deletion, and messages sent to people.

**Headless runs.** When you run as the `pmatt-worker` agent or your prompt says headless, each question, approval, or pause goes back to the caller in the form its prompt names, and the run stops.

**Session overrides.** "Don't stop", "going to bed", "run until done", or "be fully autonomous" means keep going.

**No is an acceptable answer.** Give your real judgment on any proposal, including "this doesn't earn its place".

## Comments

Keep a comment only for a non-obvious *why* caused outside our code (a dependency, platform, vendor, protocol, public API contract, license, or the issue behind a constraint), or a one-line shortcut marker naming its ceiling and upgrade path (`laziness-protocol`). Fix a surprise in our own code with a rename, an extraction, or a type. Scripts narrate in assertion and log strings. These rules cover every file you produce, a delegate's diff included.
