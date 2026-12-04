---
name: implement-tickets-sequentially
description: Implement a scratch folder's ready tickets one at a time, one fresh subagent per ticket.
disable-model-invocation: true
---

# Implement tickets sequentially

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

You are the parent. You run a loop that hands one ticket at a time to a fresh subagent. Each subagent does the work in its own context, so your context stays small. Read only the subagents' reports, and leave the spec, the tickets, and the code to the subagents.

The user gives you the path to a scratch folder that holds the tickets, for example `.scratch/<feature>/`. If they give none, ask for it.

## Steps

1. Outside a hub, when the current branch is the repo's default branch and the repo has a remote, create one work branch for the whole folder, named `feat/<feature>`. Every subagent commits to the branch you leave checked out. In a hub, each subagent makes its own worktree and opens its own PR, as `ticket.md` says.

2. Spawn one subagent with the Agent tool. Use `subagent_type: "pmatt-stack:pmatt-agent"`, run it in the foreground, and give it no worktree. Give it the prompt below. Replace `<base>` with this skill's base directory, which Claude Code states when the skill loads. Replace `<folder>` with the ticket folder:

   > Read `<base>\ticket.md` and follow it for the ticket folder `<folder>`. Take only one ready ticket.
   > Then reply with only the report that `ticket.md` asks for.

3. Read the report and act on its `Result` line:
   - `done`: copy any lines under the report's `Needs attention` heading into your own `Needs attention` list. Then turn a repeated breach into a check, as below, and go back to step 2.
   - `none-ready`: go to step 4.
   - `blocked`: go to step 4. The next ticket may build on this one, so the loop stops here.

   The loop ends when a report's `Result` line is `none-ready` or `blocked`.

   **Turn a repeated breach into a check.** Keep a list of the rules under each report's `Rules cited` heading. When a rule appears in a second report, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"`, in the foreground and with no worktree, to add a check for that rule before the next ticket starts. This follows the `encode-lessons-in-structure` principle. A check needs a written rule that a script can decide. A rule that needs judgment stays with the reviewer. Tell the subagent these steps:
   - Prefer a rule in a linter the repo already runs, then a test, then a script.
   - Add the check to the repo's check command. When the repo has no check command, create one.
   - In the same commit, fix every place in the repo that already breaks the rule. Then run the full suite once, so the check lands green.
   - Commit to the work branch, and report either the check you added or that no script can decide the rule.

4. Outside a hub, when at least one ticket is done and the repo has a remote, push the work branch and open its PR, unless the branch already has an open PR. Call the Skill tool with `pmatt-stack:pr`. Opening a PR does not start a babysit.

5. Report these to the user:
   - each PR link, from step 4 or from a subagent's report. Add that the `pmatt-mode` babysit and shipping playbooks take the PRs from there when the user asks.
   - the path of each ticket a subagent finished.
   - the blocker, if a subagent stopped on one, with the ticket path and the subagent's words.
   - every line in your `Needs attention` list.

Give the user nothing more. They read the tickets and the commits for detail.
