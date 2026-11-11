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

1. Spawn one subagent with the Agent tool. Use `subagent_type: "pmatt-stack:pmatt-agent"`, run it in the foreground, and give it no worktree. Give it the prompt below. Replace `<base>` with this skill's base directory, which Claude Code states when the skill loads. Replace `<folder>` with the ticket folder:

   > Read `<base>\ticket.md` and follow it for the ticket folder `<folder>`. Take only one ready ticket.
   > Then reply with only the report that `ticket.md` asks for.

2. Read the report and act on its `Result` line:
   - `done`: copy any lines under the report's `Needs attention` heading into your own `Needs attention` list, then go back to step 1.
   - `none-ready`: go to step 3.
   - `blocked`: go to step 3. The next ticket may build on this one, so the loop stops here.

   The loop ends when a report's `Result` line is `none-ready` or `blocked`.

3. Report these to the user:
   - the path of each ticket a subagent finished.
   - the blocker, if a subagent stopped on one, with the ticket path and the subagent's words.
   - every line in your `Needs attention` list.

Give the user nothing more. They read the tickets and the commits for detail.
