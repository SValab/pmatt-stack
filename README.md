# pmatt-stack

pmatt-stack is one Claude Code plugin that merges [Matt Pocock's skills](https://github.com/mattpocock/skills) and [Lauren Tan's pstack](https://github.com/cursor/plugins/tree/main/pstack). Matt's set covers the work before the code: grilling, domain language, specs, and tickets. pstack covers the work during and after the code: verification, adversarial review, performance work, and landing PRs. This repo holds 48 skills and 3 agents, ported to Claude Code on Windows.

[docs/catalog.md](docs/catalog.md) lists every skill, its source, and what changed. [docs/analysis.md](docs/analysis.md) is the analysis written before the port. It gives the reasons behind the choices. Where it differs from the skills, trust the skills and the catalog.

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

Then set `idea-refine`, `implement-tickets-sequentially`, and `skill-descriptions` to `"off"` under `skillOverrides` in `~/.claude/settings.json`. The plugin holds copies of all three. The plugin also ships `writing-files`, so delete any copy at `~/.claude/skills/writing-files`.

To switch the plugin off, run `claude plugin disable pmatt-stack@pmatt-stack`.

## Start here

- `/pmatt-stack:pmatt-mode <task>` matches the task to a playbook and runs it. Use it for "do this task well".
- `/pmatt-stack:pmatt-help` names the skill that fits and starts nothing.
- `/pmatt-stack:setup-pmatt-stack` sets up a repo once: issue tracker, labels, and domain docs.

For work that spans sessions, run Matt's chain: `wayfinder`, then `to-spec <map>`, then `to-tickets`, then `implement`, `implement-tickets-sequentially`, or `implement-spec`. Each build skill opens a PR when the repo has a remote. You type these skills yourself. The agent cannot call them. To land the PRs, ask `/pmatt-stack:pmatt-mode` to babysit them, then to ship them.

For a run with nobody at the keyboard, such as a factory or a script, start `claude -p --agent pmatt-stack:pmatt-worker` with the skill and the task in the prompt. `pmatt-worker` returns each question to the caller and stops, in place of waiting on a person.

## Requirements

- Node 22.18 or later, for the scripts and the `statechart` skill.
- Bun, for the PR watcher that the babysit and shipping playbooks run.
- `gh` signed in to GitHub, or `glab` for GitLab. The PR watcher covers GitHub only.
- Java 11 or later and TLC (`tla2tools.jar`), for `statechart` and the `formal-*` skills. With mise installed, the first `statechart` run installs both.
- The [`feature-map`](https://github.com/SValab/feature-map) skill and its `fmap` CLI, installed in each product repo. This plugin needs a version whose map schema is 0.2 or later. The build skills, `create-verification-skill`, and `maintain-verification-skill` call it there.

## Layout

| Path | Holds |
|---|---|
| `skills/` | the plugin's skills, one folder each |
| `agents/` | `pmatt-agent`, `pmatt-worker`, and `comment-sicko` |
| `.claude-plugin/` | `plugin.json` and `marketplace.json` |
| `upstream/` | unmodified snapshots of both sources, for diffing later versions |
| `docs/` | the catalog, the analysis, and research notes on each source set (`docs/notes/`) |
| `scripts/check-skills.mjs` | checks frontmatter, links, leftover Cursor names, `plugin.json`'s version, that the skills and agents in its `MUST_LOAD` lists load `pmatt-rules`, that no other file holds a copy of a `pmatt-rules` rule, that each code-writing spawn is typed `pmatt-stack:pmatt-agent`, that each Skill tool call names a plugin skill as `pmatt-stack:<name>`, that `agents/pmatt-worker.md` exists, and that no agent names the plugin cache |
| `scripts/eval-headless.mjs` | the headless eval of `pmatt-worker` runs, described in [MAINTAINING.md](MAINTAINING.md) |

[MAINTAINING.md](MAINTAINING.md) covers changes and upstream syncs. [CREDITS.md](CREDITS.md) names the source of each skill.
