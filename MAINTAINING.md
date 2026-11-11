# Maintaining pmatt-stack

## Change a skill

1. Edit the files under `skills/<name>/`.
2. Run `node scripts/check-skills.mjs skills/<name>` and fix each finding.
3. If the change alters a skill's source, mode, or purpose, update its row in [docs/catalog.md](docs/catalog.md). If the source changed, also update its row in [CREDITS.md](CREDITS.md).
4. If the change alters what a skill or agent does, raise `version` in [.claude-plugin/plugin.json](.claude-plugin/plugin.json).
5. Run `/reload-plugins` in an open session, or start a new one.

To add a skill, also add a catalog row and a CREDITS row. Name the folder in kebab-case. The folder name is the skill name.

## Run the headless eval

The eval proves that a headless `pmatt-worker` run follows `pmatt-rules`, not only that the text says so. Each case builds a throwaway git repo in the temp folder, runs `claude -p --agent pmatt-stack:pmatt-worker` with this plugin in it, saves the stream-json transcript beside the repo, and checks the transcript:

- `implement-clear`: `implement` on a clear ticket loads `pmatt-rules`, cites a principle whose file it read, and runs `no-comments` before its first commit.
- `implement-vague`: `implement` on a vague ticket ends with a `QUESTION:` line, never calls `AskUserQuestion`, and makes no commit.
- `diagnose-bug`: `diagnosing-bugs` on a fixture bug reads `fix-root-causes` and fails a new test before it edits the source.

Run it before you merge a change to `pmatt-rules`, to an agent under `agents/`, or to the first step of a flow skill. Each case costs a real Claude run, so the eval runs only when `PMATT_EVAL=1` is set:

```bash
PMATT_EVAL=1 node scripts/eval-headless.mjs
```

To run some cases, name them after the script. To recheck a saved transcript, run `node scripts/eval-headless.mjs check <case> <transcript.jsonl>`. Without `PMATT_EVAL=1`, the script exits without starting `claude`, so the default checks never start a run.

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

Matt Pocock keeps his beta skills in `skills/in-progress/` of his repo. When one moves to `skills/engineering/` or `skills/productivity/`, it is stable and you can port it.
