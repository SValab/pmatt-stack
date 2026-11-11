# pmatt-stack

pmatt-stack is one Claude Code plugin that merges [Matt Pocock's skills](https://github.com/mattpocock/skills) and [Lauren Tan's pstack](https://github.com/cursor/plugins/tree/main/pstack). Matt's set covers the work before the code: grilling, domain language, specs, and tickets. pstack covers the work during and after the code: verification, adversarial review, performance work, and landing PRs. This repo holds 56 skills and 3 agents, ported to Claude Code on Windows.

[docs/catalog.md](docs/catalog.md) lists every skill, its source, and what changed. [docs/analysis.md](docs/analysis.md) explains the choices.

## Install

The repo is its own plugin marketplace. Claude Code reads a local marketplace from its folder without copying it, so an edit to this repo takes effect at the next session start, or after `/reload-plugins`.

```bash
claude plugin marketplace add https://github.com/SValab/pmatt-stack
```

```bash
claude plugin install pmatt-stack@pmatt-stack
```

Switch off the skills this plugin replaces, so that Claude Code does not load two copies of a skill:

```bash
claude plugin disable mattpocock-skills@mattpocock
```

Then set `idea-refine`, `implement-tickets-sequentially`, and `skill-descriptions` to `"off"` under `skillOverrides` in `~/.claude/settings.json`. The plugin holds copies of all three. `writing-files` stays global, and the plugin calls it by name.

To switch the plugin off, run `claude plugin disable pmatt-stack@pmatt-stack`.

## Start here

- `/pmatt-stack:pmatt-mode <task>` matches the task to a playbook and runs it. Use it for "do this task well".
- `/pmatt-stack:pmatt-help` names the skill that fits and starts nothing.
- `/pmatt-stack:setup-pmatt-stack` sets up a repo once: issue tracker, labels, and domain docs.

For work that spans sessions, run Matt's chain: `wayfinder`, then `to-spec`, then `to-tickets`, then either `implement` or `implement-spec`. You type these skills yourself. The agent cannot call them.

## Layout

| Path | Holds |
|---|---|
| `skills/` | the plugin's skills, one folder each |
| `agents/` | `pmatt-agent`, `pmatt-worker`, and `comment-sicko` |
| `.claude-plugin/` | `plugin.json` and `marketplace.json` |
| `upstream/` | unmodified snapshots of both sources, for diffing later versions |
| `docs/` | the catalog, the analysis, and per-skill research notes |
| `scripts/check-skills.mjs` | checks frontmatter, links, leftover Cursor names, `plugin.json`'s version, that the skills and agents in its `MUST_LOAD` lists load `pmatt-rules` and hold no copy of its rules, that `agents/pmatt-worker.md` exists, and that no agent names the plugin cache |

[MAINTAINING.md](MAINTAINING.md) covers changes and upstream syncs. [CREDITS.md](CREDITS.md) names the source of each skill.
