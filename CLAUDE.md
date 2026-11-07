# pmatt-stack

This repo is a Claude Code plugin. Each folder under `skills/` is one skill.

- Before you add, rename, or remove a skill, read [docs/catalog.md](docs/catalog.md). It fixes each skill's name, mode, and source.
- Change `upstream/` only through the steps in [Pull in upstream changes](MAINTAINING.md#pull-in-upstream-changes). `upstream/` holds the source snapshots, and those steps use them as the base for upstream diffs.
- After every skill edit, run `node scripts/check-skills.mjs`. Fix each finding before you commit.
- Name only the `opus` and `sonnet` models in skills.
- Call `writing-files` by name and keep its files out of this repo. It is a global skill in `~/.claude/skills/`.
