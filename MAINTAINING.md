# Maintaining pmatt-stack

## Change a skill

1. Edit the files under `skills/<name>/`.
2. Run `node scripts/check-skills.mjs` and fix each finding. Run it over the whole plugin, not one folder, because a change to one skill can break a rule that another file checks.
3. If the change alters a skill's source, mode, or purpose, update its row in [docs/catalog.md](docs/catalog.md). If the source changed, also update its row in [CREDITS.md](CREDITS.md).
4. If the change alters what a skill or agent does, raise `version` in [.claude-plugin/plugin.json](.claude-plugin/plugin.json).
5. Run `/reload-plugins` in an open session, or start a new one.

To add a skill, also add a catalog row and a CREDITS row. Name the folder in kebab-case. The folder name is the skill name.

## Run the unit tests

Run the tests for each script you change. One command runs the tests for the scripts in `scripts/`, `skills/implement-spec/scripts/`, `skills/show-me-your-work/scripts/`, and `skills/no-comments/scripts/`:

```bash
node --test scripts/test/*.test.mjs skills/implement-spec/scripts/test/*.test.mjs skills/show-me-your-work/scripts/test/*.test.mjs skills/no-comments/scripts/test/*.test.mjs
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

Each run passes `--setting-sources project,local`, so your user `settings.json` stays out, along with its hooks and the plugins it enables. It also disables `pmatt-stack@pmatt-stack` with `--settings`, so an installed copy cannot shadow the one under test. Your login still works. Managed settings and their hooks still load, and so can your user `CLAUDE.md`, your skills and agents under `~/.claude/`, and your MCP servers. Any of them can change how the Worker behaves, so read a failure with them in mind.

Before you merge a change to `pmatt-rules`, to an agent under `agents/`, or to the first step of a flow skill, run the eval. Each case costs a real Claude run, so the eval runs only when `PMATT_EVAL=1` is set:

```bash
PMATT_EVAL=1 node scripts/eval-headless.mjs
```

To run some cases, name them after the script. To recheck a saved transcript, run `node scripts/eval-headless.mjs check <case> <transcript.jsonl>`. Without `PMATT_EVAL=1`, the script exits 0 without starting `claude`.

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
