---
name: retro
description: Review a coding session with three parallel reviewers, filter their findings, and propose changes to the agent's environment, applied only after you approve them.
disable-model-invocation: true
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else. Every step below that asks or waits on the user follows the headless rule in `pmatt-rules`: in a headless run, the question goes back to the caller.

The user has asked for a **retrospective**. You are suggesting improvements to the coding agent's **environment** to improve future runs: navigation pointers, automated checks, coding standards, steering files, tooling, and skills. Skip findings about one-off problems, because they will not recur. Skip the retro when the session was trivial or off-topic, and say so.

## Steps

1. Call the Skill tool with `pmatt-stack:writing-for-agents` for the writing style guide.

2. **Locate the session.** Use the current session unless the user names another. Read transcripts only from this workspace's folder, `~/.claude/projects/<slug>/`. The `<slug>` is the workspace path with each `:`, `\`, `/`, `_`, and `.` replaced by `-`, so `C:\Development\my_app` becomes `C--Development-my-app`. Globbing across other project folders reads private chats from unrelated work.

   ```bash
   ls -t ~/.claude/projects/<slug>/*.jsonl | head -5
   ```

   Each session is `<session-id>.jsonl`, and its subagents' transcripts sit in `<session-id>/subagents/*.jsonl`. Take the file whose first `"type":"user"` line holds the session's opening prompt. A resumed or compacted session can leave several files with the same opening prompt, and the newest holds the latest work. Take the newest one, by modified time, that holds the retro invocation. If no file matches, write a short digest of the session and pass the digest to the reviewers in place of the transcript path.

3. **Spawn three reviewers in parallel** with three Agent calls in one message. Give each call `subagent_type: "general-purpose"`, so the reviewer keeps MCP access to the tickets and traces the transcript cites. Each template already says "do not modify files". Pass each template verbatim, with the transcript path or the digest substituted where marked. All four agents in this skill run on one model family, so the spread of findings comes from the lenses, not the models.

   | Lens | `model` | `effort` | Template | Categories it owns |
   |---|---|---|---|---|
   | Judgment | `opus` | `high` | [references/judgment-reviewer.md](references/judgment-reviewer.md) | Coding standards, Global steering files, No-ops |
   | Tooling | `sonnet` | `high` | [references/tooling-reviewer.md](references/tooling-reviewer.md) | Navigation, Automated checks, Tool economy, Information access |
   | Divergent | `opus` | `high` | [references/divergent-reviewer.md](references/divergent-reviewer.md) | Second-order effects and skipped verification, across every category |

4. **Synthesize.** One Agent call, `subagent_type: "general-purpose"`, `model: "opus"`, `effort: "high"`. Pass [references/synthesizer.md](references/synthesizer.md) verbatim, with each reviewer's full output inlined where marked. The synthesizer returns Accepted, Rejected, and Backlog lists.

5. **Check for structure.** If a lint rule, script, hook, CI job, or runtime check would enforce an Accepted item more reliably than prose, move the item to Backlog. Default to building the check over writing the rule. For the ranking, call the Skill tool with `pmatt-stack:principles` and read `encode-lessons-in-structure.md`.

6. **Present and wait.** Show the full Accepted, Rejected, and Backlog lists, most severe first, and wait for explicit approval before you apply anything. The user picks which rows to apply and may change a row's Routing. Then apply each approved row:
   - A one-line edit (a bullet, a tightened sentence, a stale fact corrected): make it directly.
   - A larger skill edit, a new skill, or a `tune description:` row: call the Skill tool with `pmatt-stack:writing-for-agents` first, and with `skill-descriptions` for any description.
   - An approved Backlog item: build the check, or file it on the issue tracker, as the user picks.

   Never edit a skill under `~/.claude/plugins/cache/`: the next plugin update overwrites it. Before approval, show where the edit lands: the plugin's source repo when the user has it checked out, otherwise a copy in `.claude/skills/<skill>/`. If the skill's repo ships a skill checker, such as `node scripts/check-skills.mjs`, run it on every skill you touched. Never open a PR or push.

7. **Summarize** in a short list:
   - Edits applied: the file, and what changed, one line each.
   - Checks built or filed: one line each.
   - Dropped: one line per rejected finding, with the synthesizer's reason.

## Categories

The reviewers look for candidates in these categories. Each category's _Use when_ clause says when it applies.

- **Navigation**: how easy was it for the agent to find the right files? Are there hidden dependencies between files? Would a **navigation pointer** make it easier? _Use when_ the session took a long time to find a piece of information.
- **Automated checks**: are there automated checks that could catch errors the agent made? Linting, typing, tests, filesystem linters? Read the repo's own check command first (its `package.json`/build-tool `lint`/`check` scripts, its CI workflow), so a check that already exists but sits unwired or silently broken is the finding, not a reinvention. A repo with no **guardrail** (no pre-commit hook and no CI job running its lint/typecheck/test command) is itself a finding: an un-linted repo is a standing missed opportunity, not a neutral default. _Use when_ the agent made a mistake an automated check could have caught, or the repo has no guardrail at all.
- **Coding standards**: should the **reviewer agent** be given a new rule to enforce? Should an existing rule be removed or clarified? Classify the violation first: a **mechanical** one (a fixed syntactic pattern, a banned API, an import shape, a file-location rule) gets a deterministic check, full stop: a custom rule in the repo's own linter, a new pre-commit hook, or a new CI job, whichever the repo's language and existing guardrail make cheapest. Default to building the check over writing the rule. Reserve `CODING_STANDARDS.md` for genuine **judgement calls** (cross-file consistency, "matches the surrounding style," anything no guardrail could ever substitute for). _Use when_ the reviewer agent failed to catch a mistake.
- **Global steering files**: are there steering instructions in `CLAUDE.md` or `AGENTS.md` that belong in coding standards or automated checks instead? _Use when_ the steering file is particularly large - in the repo OR the user's global scope.
- **Tool economy**: did the agent make expensive tool calls that could be streamlined? Is there any custom tooling (CLI's, MCP's) that is particularly token-inefficient? _Use when_ the agent made an expensive tool call.
- **No-ops**: look for instructions in steering files that don't modify the agent's behavior. _Use when_ the steering files are large and unwieldy.
- **Information access**: look for opportunities to increase the agent's access to information. Teeing dev server logs, readonly access to third-party services. _Use when_ a crucial piece of information was not available to the agent, or the user supplied context that the agent could have fetched.

## Reference

### Implementation vs Review

Remember that all work goes through two stages: implementation and review. The implementation agent has the most **context pressure**. They are responsible for exploration, writing code, and debugging failures.

The review agent has the least context pressure - it receives a diff, so no exploration needed. It often does not need to write code or debug.

This means that the review agent should be responsible for imposing coding standards, not the implementation agent.

### Files

You have access to several files in the repo:

- `CLAUDE.md`/`AGENTS.md`: these files are pushed to the context window of any agent working in this repo. They should be used incredibly sparingly, usually only for **navigation pointers** to other files.
- `CODING_STANDARDS.md`: this file is read during review, not implementation. Add **navigation pointers** to docs folders if the standards file gets more than 1,000 lines long.
- Docs: use docs as references files, pointed to by other files. Look for existing docs before writing new ones.
- Skills: use skills for docs (since their description goes into the agent's context window), or for user-invoked commands. Follow the advice in the `writing-for-agents` skill.
