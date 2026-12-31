# Maintaining pmatt-stack

## Change a skill

1. Edit the files under `skills/<name>/`.
2. Run `node scripts/check-skills.mjs` and fix each finding. Run it over the whole plugin, not one folder, because a change to one skill can break a rule that another file checks.
3. If the change alters a skill's source, mode, or purpose, update its row in [docs/catalog.md](docs/catalog.md). If the source changed, also update its row in [CREDITS.md](CREDITS.md).
4. If the change alters what a skill or agent does, raise `version` in [.claude-plugin/plugin.json](.claude-plugin/plugin.json).
5. Run `/reload-plugins` in an open session, or start a new one. Codex runs an installed copy of the plugin. To update that copy from a marketplace added as this local folder, run `codex plugin add pmatt-stack@pmatt-stack` again and start a new session. For a marketplace added from GitHub, push first, then run `codex plugin marketplace upgrade` before the `add`.

To add a skill, also add a catalog row and a CREDITS row. Name the folder in kebab-case. The folder name is the skill name.

## Run the unit tests

Run the tests for each script you change. One command runs the tests for the scripts in `scripts/`, `skills/implement-spec/scripts/`, `skills/to-tickets/scripts/`, `skills/tdd/scripts/`, `skills/multi-machine/scripts/`, `skills/show-me-your-work/scripts/`, and `skills/no-comments/scripts/`:

```bash
node --test scripts/test/*.test.mjs skills/implement-spec/scripts/test/*.test.mjs skills/to-tickets/scripts/test/*.test.mjs skills/tdd/scripts/test/*.test.mjs skills/multi-machine/scripts/test/*.test.mjs skills/show-me-your-work/scripts/test/*.test.mjs skills/no-comments/scripts/test/*.test.mjs
```

Name the test files, as above. With a folder in place of the files, `node --test` fails.

The PR watcher needs Bun. Run `bun install` once in `skills/pmatt-mode/scripts`, then run its tests from that folder:

```bash
bun test watch-pr
```

The `statechart` scripts run their tests from `skills/statechart/scripts`. Run `npm install` there once. Set `TLA2TOOLS` to the path of `tla2tools.jar` and `JAVA` to the Java binary, or the 70 TLC tests skip. The live Lean tests run only when `LEAN_SYSROOT` is set, and the POSIX signal tests skip on Windows.

```bash
npm test
```

## Run the headless eval

The eval proves that a headless `pmatt-worker` run follows `pmatt-rules`, not only that the text says so. Each case builds a throwaway git repo in the temp folder, runs `claude -p --agent pmatt-stack:pmatt-worker` with this plugin in it, saves the stream-json transcript beside the repo, and checks the transcript:

- `implement-clear`: `implement` on a clear ticket loads `pmatt-rules`, cites a principle whose file it read, commits, and runs `no-comments` before its first commit.
- `implement-vague`: `implement` on a vague ticket ends with a final message whose first line starts `QUESTION:`, never calls `AskUserQuestion`, and makes no commit.
- `diagnose-bug`: `diagnosing-bugs` on a fixture bug fixes the source, reads `fix-root-causes` before the fix, and fails a new test before the fix.

The checks count only the Worker's own tool calls, not a subagent's, and count a principle read only when the file sits under this plugin's `skills/principles/`. A read is a Read tool call, or a Bash command that runs a whole-file `cat` or `Get-Content`, optionally after a `cd` in the same command. A partial read such as `head` does not count. The checks split each Bash command at `&&`, `||`, `;`, `|`, and newlines outside quotes, so a test that one Bash call writes and then runs counts in that order. A run that outlives `PMATT_EVAL_TIMEOUT_MS` (20 minutes by default) fails its case with `timeout`.

The eval is a script and not a `claude plugin eval` suite, because a suite cannot choose the agent that a run starts.

Each Claude Code run passes `--setting-sources project,local`, so your user `settings.json` stays out, along with its hooks and the plugins it enables. It also disables `pmatt-stack@pmatt-stack` with `--settings`, so an installed copy cannot shadow the one under test. Your login still works. Managed settings and their hooks still load, and so can your user `CLAUDE.md`, your skills and agents under `~/.claude/`, and your MCP servers. Any of them can change how the Worker behaves, so read a failure with them in mind.

Before you merge a change to `pmatt-rules`, to an agent under `agents/`, or to the first step of a flow skill, run the eval. Each case costs a real model run, so the eval runs only when `PMATT_EVAL=1` is set:

```bash
PMATT_EVAL=1 node scripts/eval-headless.mjs
```

To run the same cases on Codex, set `PMATT_EVAL_HARNESS=codex`. Run the Codex eval before you merge a change to `skills/pmatt-rules/codex.md`:

```bash
PMATT_EVAL=1 PMATT_EVAL_HARNESS=codex node scripts/eval-headless.mjs
```

Each Codex run starts `codex exec --ignore-user-config`, so an installed copy of the plugin stays out, and the prompt names this repo's `agents/pmatt-worker.md`. Codex has no Skill tool, so a whole-file read of a skill's `SKILL.md` counts as the skill call. The checks read PowerShell commands by their text. Before you act on a failure, read the transcript for a command form that the checks do not know.

To run some cases, name them after the script. To recheck a saved transcript, run `node scripts/eval-headless.mjs check <case> <transcript.jsonl>`. Without `PMATT_EVAL=1`, the script exits 0 without starting Claude Code or Codex.

## Test a change to how tickets are built

Four scripts judge a change to `implement-spec`, `to-tickets`, `tdd`, or `code-review` before a phase runs on it. Each reads a data file of the project that you test with, so no project name is in the code. Use the cheapest script that can show the change:

| The change is about | Script | What it costs |
|---|---|---|
| Batches, the order of tickets, or how many jobs run at once | `schedule-replay.mjs` | Nothing |
| What finished jobs did: minutes, tokens, reading, test runs, breaks | `scorecard.mjs` | Nothing |
| The speed or cost of a build, or whether a change breaks it | `small-test.mjs` | About 7 minutes, and 1 to 2 USD a build |
| How a ticket is built, or which model builds it | `replay.mjs` | Real model runs |

**Schedule replay.** `node scripts/schedule-replay.mjs <schedule.json>` runs a finished phase's ticket graph with its real times under other policies, and prints the hours for each policy and job count.

**Scorecard.** `node scripts/scorecard.mjs <settings.json>` scores each finished job from its transcript, and prints the medians for each role and plugin version. `--compare <a> <b>` puts two versions side by side. Since 0.29.0 each job records its plugin version. The cost weighs the kinds of tokens at one model's rates, so never compare the cost of two models with it. With fewer than 11 jobs for each version, it cannot show a 25% cut.

**Small test.** `PMATT_EVAL=1 node scripts/small-test.mjs --arm old=<commit> --arm new=<commit> --out <folder> --work <folder>` builds two tickets of a small made-up project, three times for each version, all at once. Hidden checks then test each build. Opus, Sonnet and Haiku each pass every check, so a full score does not prove that a change keeps the quality on large tickets. Use `replay.mjs` for that.

**Ticket replay.** `replay.mjs` builds a finished ticket again, once for each arm. An arm is a plugin commit with a model and its own rule files. Each arm works in a copy of the repo that holds no commit after the start of the ticket. A reviewer that does not know the arm grades the work, and a second reviewer throws out findings that are not real. Run the commands in this order:

```bash
PMATT_EVAL=1 node scripts/replay.mjs run <cases.json> --out <folder> --work <folder>
PMATT_EVAL=1 node scripts/replay.mjs grade <cases.json> --out <folder> --work <folder>
node scripts/replay.mjs table <cases.json> --out <folder>
node scripts/replay.mjs clean <cases.json> --work <folder>
```

- Without `PMATT_EVAL=1`, `run` and `grade` print the plan with its largest cost, and start nothing. `--case` and `--arm` limit either command to the cases and arms that you name.
- `table` compares the arms with the pass marks in the case file. Write the marks before you run an arm.
- After a crash, start the same `run` again. It skips each arm that has a result.
- A result with `"valid": false` proves nothing: the arm loaded another plugin, or read a folder that holds the real solution.

## Pull in upstream changes

`upstream/` holds the source skills at the commits in [upstream/UPSTREAM.md](upstream/UPSTREAM.md). They are the base for each diff, so change them only in step 4, when you copy a new snapshot over them.

1. Clone both sources into `.scratch/src/`. Git ignores that folder.

   ```bash
   git clone https://github.com/mattpocock/skills .scratch/src/mattpocock
   ```

   ```bash
   git clone --depth 1 https://github.com/cursor/plugins .scratch/src/cursor-plugins
   ```

2. List what changed upstream since the port:

   ```bash
   git diff --no-index --stat upstream/mattpocock-skills/skills .scratch/src/mattpocock/skills
   ```

   ```bash
   git diff --no-index --stat upstream/pstack/skills .scratch/src/cursor-plugins/pstack/skills
   ```

   To read one skill's diff, drop `--stat` and add the skill's folder to both paths.

3. Port each change into `skills/`, and apply the renames in the catalog's [Replacements across every skill](docs/catalog.md#replacements-across-every-skill) table. Skip changes to the skills under [Left out](docs/catalog.md#left-out).
4. Copy the new upstream files over the matching folders in `upstream/`. Write the new commit hashes and dates in `upstream/UPSTREAM.md` and in the source list at the top of `CREDITS.md`.
5. Run `node scripts/check-skills.mjs`, then commit the port and the new snapshot together.

The two sources this plugin borrows from, marked **A** and **B** in [CREDITS.md](CREDITS.md), have no snapshot in `upstream/`. To pull in their changes, clone each one into `.scratch/src/`, then list its commits since the commit that CREDITS.md names:

```bash
git -C .scratch/src/adhd log --oneline 47beee2..HEAD
```

```bash
git -C .scratch/src/bostonaholic log --oneline 0d9d286..HEAD -- skills/productivity/defining-problems
```

Port each change by hand into the skills that CREDITS.md marks **A** or **B**, then write the new commit hash and date in CREDITS.md.

Matt Pocock keeps his beta skills in `skills/in-progress/` of his repo. When one moves to `skills/engineering/` or `skills/productivity/`, it is stable and you can port it.
