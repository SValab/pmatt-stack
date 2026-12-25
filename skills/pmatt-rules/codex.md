# Running on Codex

These skills are written in Claude Code's terms. On Codex, every rule and step still holds. Read each Claude Code term below as its Codex equivalent.

`<plugin>` is the folder that holds `skills/` and `agents/`, two levels above the folder of any skill in this plugin.

## Skills

| The skill says | On Codex |
|---|---|
| Call the Skill tool with `pmatt-stack:<name>`, run the `<name>` skill, or a **bold** skill name | Read `<plugin>/skills/<name>/SKILL.md` in full and follow it. Read it again after a compaction. |
| This skill's base directory | The folder that holds its `SKILL.md`. Relative links resolve against the file that holds them. |
| A project skill: `feature-map`, `verify-<app>`, `formal-<area>` | Read `.claude/skills/<name>/SKILL.md` in the repo. Codex does not list these skills. Create them in the same folder, so that one copy serves both harnesses. Claude Code hooks in these skills do not run on Codex, so follow the rule each hook enforces from the skill's text. A skill is missing only when its file is missing. |
| `~/.claude/plugins/cache/` | `~/.codex/plugins/cache/`. Change a plugin skill in the plugin's source repo, then install the plugin again. Codex does not load a copy from `.claude/skills/`. |
| Tell the user to type `/pmatt-stack:<name>` | Tell the user to type `$pmatt-stack:<name>`. A user-invoked skill still waits for the user, even though you could read its file. |
| `/clear` | `/new` |
| `CLAUDE.md` | Codex loads only `AGENTS.md`. When the repo has a `CLAUDE.md`, read it and follow it. When a skill has to create one of the two, create `AGENTS.md`. |
| `AskUserQuestion` | Your own tool for asking the user, or plain text when you have none. |

Commands in these skills are written for Git Bash. From PowerShell, run one that uses Bash syntax, or a `.sh` script, through `& "$(git --exec-path)/../../../bin/bash.exe" -c '<command>'`. Plain `bash` on Windows can start WSL, which lacks your Windows tools and `C:/` paths.

## Subagents

A step that says to spawn a subagent is the explicit instruction that Codex requires before you call `spawn_agent`. Pass `fork_turns: "none"`, because each brief is written for a fresh context.

| The skill says | On Codex |
|---|---|
| `subagent_type: "pmatt-stack:<agent>"` | Open the message with: "Read `<plugin>/skills/pmatt-rules/codex.md`, then `<plugin>/agents/<agent>.md`, and follow both." Write both paths in full. |
| `subagent_type: "Explore"` | Say "do not edit files" in the message. |
| Any other type, or none | Send the brief as it is. |
| `model: "opus"` | Leave `model` out, so the subagent runs on this session's model. |
| `model: "sonnet"` | Call `list_agent_models` and pass a current model that its description recommends for everyday coding. When that is this session's model, leave `model` out. |
| `effort` | Pass the same value as `reasoning_effort`. |
| Run it in the background and wait for its notice | Call `wait_agent` until its final answer arrives. Ending your turn stops the wait. |
| Send a message to an existing subagent | `followup_task` |
| `SendMessage` to a session on another machine | Give the user the message to paste into that session. |
| Stop a subagent | `interrupt_agent` |

In every report, name the model that ran, where the skill asks for `opus` or `sonnet`.

A subagent may spawn its own subagents when a skill it runs says to. When its spawn fails, it does that step itself and says in its report that the step had no independent reviewer.

**Worktrees.** `spawn_agent` has no `isolation` setting, and every subagent starts in your working directory. For `isolation: "worktree"`:

1. Add `.claude/worktrees/` to `.git/info/exclude` when the repo does not ignore it.
2. For a new branch, run `git worktree add .claude/worktrees/<branch> -b <branch> <start commit>`. For an existing branch that the worker commits to, leave out `-b <branch>` and give the branch as the start commit. For a worker that only reads or runs the code, run `git worktree add --detach .claude/worktrees/<name> <commit>`, with a `<name>` that is no branch's name.
3. Put the worktree's absolute path in the brief, and say that every command and every edit happens there. Say that the branch is already checked out, in place of any step that creates it.
4. After the work has landed or been dropped, run `node <plugin>/skills/implement-spec/scripts/cleanup-worktree.mjs <worktree> <branch>` from the main checkout, with `<name>` in place of `<branch>` for a detached worktree. On Windows, `git worktree remove` can delete files outside the worktree.

## Waiting

A command that outlives its first call returns a session id. The command cannot wake you after your turn ends, so keep the turn open until you have its output. For a background Bash run, collect the output with `write_stdin`. For the Monitor tool, run one command that checks the condition on an interval and exits when the condition holds, then collect its output with `write_stdin` too.

## Approvals

The default sandbox blocks writes to `.git`, network access, and some tools outside the workspace, such as a Node version manager. Request an approval through your shell tool's escalation, and name the step that needs it, for:

- every git command that writes, such as `add`, `commit`, `checkout`, `merge`, `rebase`, `push`, and `worktree`
- `gh`, package installs, and other network commands
- scripts that run git, such as `merge-ticket.mjs` and `cleanup-worktree.mjs`

A command that the sandbox blocks has not been refused. Rerun the same command with escalation, even where a brief says to stop on a denied call. When the approval itself is refused, stop and report the step as blocked.

## Headless runs

| The skill says | On Codex |
|---|---|
| `claude -p` | `codex exec --approve-for-me`, with the prompt on stdin |
| `--agent pmatt-stack:pmatt-worker` | Open the prompt with: "Read `<plugin>/agents/pmatt-worker.md` and follow it for this run." |
| `--model opus`, `--model sonnet` | `-m` with this session's model for `opus`, and with the everyday coding model from [Subagents](#subagents) for `sonnet` |
| `--output-format stream-json` | `--json` |
| `--no-session-persistence` | `--ephemeral` |
| `--setting-sources`, `--settings`, `--plugin-dir` | `--ignore-user-config`, which keeps the installed plugin out. In the prompt, name the plugin copy to test by its path. On Windows, also pass `-c 'windows.sandbox="elevated"'`, because that setting lives in the config you skipped. |

## Transcripts

Codex keeps every workspace's transcripts together, as `~/.codex/sessions/<yyyy>/<mm>/<dd>/rollout-*.jsonl`. The first line of each file names its workspace in `payload.cwd`. Read that line alone first, and read the rest of a file only when the line names this workspace. The other files hold unrelated private chats. This session's file name ends in the id that the `CODEX_THREAD_ID` environment variable holds. A subagent's transcript is a file of its own, whose first line holds the parent's id in `payload.parent_thread_id`, so the newest file can be a subagent's. `calls.js` in **show-me-your-work** reads this format too.
