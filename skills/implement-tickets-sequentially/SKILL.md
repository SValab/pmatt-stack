---
name: implement-tickets-sequentially
description: Implement a scratch folder's ready tickets one at a time, one fresh subagent per ticket.
disable-model-invocation: true
---

# Implement tickets sequentially

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`.

You run a loop that hands one ticket at a time to a fresh subagent, so your context stays small. Read only the subagents' reports, and leave the spec, the tickets, and the code to them.

The user gives you the scratch folder that holds the tickets, such as `.scratch/<feature>/`. If they give none, ask for it.

## Steps

1. Outside a hub, when the current branch is the default branch and the repo has a remote, create one work branch for the folder, `feat/<feature>`. Every subagent commits to the branch you leave checked out. In a hub, each subagent opens its own PR.

2. Spawn one subagent with the Agent tool, `subagent_type: "pmatt-stack:pmatt-agent"`, in the foreground, with no worktree, and this prompt, where `<base>` is this skill's base directory and `<folder>` is the ticket folder:

   > Read `<base>\ticket.md` and follow it for the ticket folder `<folder>`. Take only one ready ticket.
   > Then reply with only the report that `ticket.md` asks for.

3. Act on the report's `Result` line:
   - `done`: copy its `Needs attention` lines into your own `Needs attention` list, turn a repeated breach into a check as below, and go back to step 2.
   - `none-ready` or `blocked`: go to step 4. A later ticket may build on a blocked one, so the loop stops.

   **Turn a repeated breach into a check** (the `encode-lessons-in-structure` principle). Track the rules each report lists under `Rules cited`. When a rule appears in a second report and a script could decide it, spawn a subagent with step 2's settings, before the next ticket. Brief it to add a check for the rule to the repo's check command, creating that command if none exists. Tell it to prefer a linter rule the repo already runs, then a test, then a script. Tell it to fix every existing breach in the check's commit, run the full suite once so the check lands green, commit to the work branch, and report either the check or that no script can decide the rule. A rule that needs judgment stays with the reviewer.

4. When two or more tickets are done, spawn one subagent with step 2's settings, briefed to call the Skill tool with `pmatt-stack:consolidate-tests` with the diff since the work branch left the default branch as the scope, commit to the work branch, and report. When `CODING_STANDARDS.md` names a Slow run in its test plan, brief it to run that once at the end too, and the `deep` tier of each `formal-*` skill whose model the work changed.

5. Outside a hub, when any ticket is done and the repo has a remote, push the work branch. If the branch has no PR, open one with `pmatt-stack:pr`.

6. Report only these to the user:
   - each PR link, noting that the `pmatt-mode` babysit and shipping playbooks take the PRs on request
   - each finished ticket's path
   - the consolidation's test count and minutes, before and after
   - any blocker, with its ticket path and the subagent's words
   - every line in your `Needs attention` list
