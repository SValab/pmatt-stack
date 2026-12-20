# C: Matt Pocock skills: in-progress/, misc/, repo meta

Source: `github.com/mattpocock/skills` (shallow clone, single commit `4ae2317`, 2026-10-31, "software-factory: glossary skill for designing a factory (#1316)"). Package version 1.3.2. Three unreleased changesets pending (chief-of-staff wiki/procedures, implement-spec fresh implementer per ticket, software-factory added).

Flags key: **UI** = user-invoked (`disable-model-invocation: true` in SKILL.md + `policy.allow_implicit_invocation: false` in `agents/openai.yaml`). **MI** = model-invoked (neither flag).

---

## 1. Skills

### in-progress/ (beta bucket)

Bucket README: "public on purpose: try them and tell me what breaks". Excluded from plugin, top-level README, and docs pages; "can change or disappear without warning". Install one at a time: `npx skills@latest add mattpocock/skills --skill=<name>`. Note: README lists 7 skills; `chief-of-staff` exists but is **missing from the bucket README** (invariant violation).

#### chief-of-staff
- **Frontmatter:** "Pursue a long-running goal in a single session by co-ordinating subagents." UI (has openai.yaml with policy false). No argument-hint.
- **Purpose:** A long-lived orchestrator session acting as "Directly Responsible Individual" for a goal. Thinks on two tracks: tactical (finish this task) and strategic (change the environment so the *next* task goes better).
- **Workflow:**
  1. Suggest recurring schedules "harness-permitting".
  2. Do all work in background subagents, fresh context each; talk to them via sparse **context pointers** (research notes, commits, wiki pages), not duplicated info.
  3. Keep memory in a **wiki** (folder of interlinked markdown). Look for an existing shared wiki first; else agree a location with user before first write. `index.md` lists every page + one-line summary by category; one page per thing (decision, recurring problem, subsystem, user preference); sources are cited, never copied.
  4. Three wiki ops: **Ingest** (update every touched page + index), **Query** (read index before decisions; file worthwhile answers as pages), **Lint** (contradictions, orphans, stale claims; suggest as a schedule).
  5. "Write history, not the present": date every claim, cite `repo@commit` for code claims, never "currently/now/is" without a date; supersede rather than rewrite.
  6. Procedures loaded by **relative path** to sibling skills: run `../retro/SKILL.md` on ~1 in 5 subagent sessions (failures first) and act on findings itself; for large work: `../to-spec` -> `../to-tickets` -> publish -> `../implement-spec`.
  7. Strategic view, applied to "any and all work, FIRST": build a **pit of success** (constrained APIs, lint rules that force correctness, `CODING_STANDARDS.md` for reviewers), give agents **data sources** (dev-server/prod logs, test DBs, browser), enforce a **"no workarounds"** rule.
- **Artifacts:** wiki pages + `index.md`; schedules; specs/tickets via sibling skills.
- **Links:** retro, to-spec, to-tickets, implement-spec (all UI, so it reads their SKILL.md by path instead of calling the Skill tool; the changeset says this is deliberate "so they can stay user-invoked").
- **Harness assumptions:** background subagents, schedules (Claude Code routines/cron), long sessions surviving compaction; siblings installed flat side by side (`../retro/`), which holds for skills.sh and `link-skills.sh` installs, but the plugin's internal layout is `skills/engineering/retro`, and `chief-of-staff` lives in `in-progress/`, so `../retro/SKILL.md` resolves to `skills/in-progress/retro` in-repo (does not exist). Works only in flat installs.
- **Distinctive ideas:** LLM-wiki-as-memory with dated, commit-pinned historical claims; tactical/strategic dual track; retro sampling of subagent sessions; "every user message is an excuse" to improve the environment.
- **Weaknesses/maturity:** Beta. Relative-path skill loading contradicts the repo's own `.agents/invocation.md` rule (no `../other-skill/FILE.md` cross-refs) and the UI-can't-reach-UI invariant: it is a workaround around the invariant. Not in bucket README. "Strategic View" section is exhortation-heavy ("Be relentless"). No exit criteria.

#### claude-handoff
- **Frontmatter:** "Hand the current conversation off to a fresh background agent that picks up the work immediately." UI. `argument-hint: "What will the next session be used for?"`
- **Purpose:** Variant of promoted `handoff` that also *launches* the successor.
- **Workflow:** write handoff summary to OS temp dir; run `claude --bg --name "<descriptive name>" -- "$(cat <file>)"` (file indirection avoids shell expansion of backticks/`$`); always pass `--name`; include "suggested skills" section; reference existing artifacts (specs, ADRs, issues, commits) by path/URL rather than duplicating; redact secrets/PII; tailor to args.
- **Artifacts:** temp summary file; a running background Claude agent (managed via `claude agents`).
- **Links:** none explicit (sibling of productivity/handoff).
- **Harness assumptions:** Claude Code only (`claude --bg`, `claude agents`). Name says so.
- **Distinctive:** handoff + spawn in one move; shell-safety trick; "suggested skills" section.
- **Weaknesses:** Harness-specific, which SCOPE.md says doesn't fit the philosophy for promoted skills, so likely to stay beta or stay named `claude-*`. 18 lines; doesn't say what the temp dir is (the promoted `handoff` got that fix in 1.3.2).

#### loop-me
- **Frontmatter:** "Grill me about specs for the workflows I want to build, within this workspace." UI. `argument-hint: "A workflow to design, or nothing to go find one"`.
- **Purpose:** Stateful, multi-session grilling whose only output is **workflow** specs for delegating recurring parts of the user's life.
- **Vocabulary:** **loop** (recurring pattern: career, week, morning, a repeated activity; "loops within loops"), **workflow** (spec of one loop; loop is its running instantiation), **trigger** (event vs schedule; event usually more efficient), **checkpoint** (HITL point), **push right** (defer checkpoint as late as possible), **brief** (decision-ready summary at a checkpoint with link to asset; "The user reads a brief, not a draft"). "Mandate nothing structural": no AI/checkpoint/schedule unless grilling shows it's needed.
- **Workflow:** run grilling discipline (rounds, recommended answer each); create/edit/delete specs as decisions resolve; if `NOTES.md` thin, interview about the user's world first; record canonical terms there.
- **Done:** "an implementer agent could build it without asking a single question."
- **Artifacts:** `workflows/*.md` (source of truth), `NOTES.md` (user's world, tools, channels, terminology).
- **Links:** `/grilling` named in prose (not "call the Skill tool", so it violates the repo convention from 1.3.0).
- **Harness:** neutral.
- **Distinctive:** loop lens for personal automation; push-right checkpoints; brief vs draft. Overlaps conceptually with software-factory (trigger, run) and teach (stateful cwd workspace).
- **Weaknesses:** Small (32 lines), no session-resume procedure, no format for a workflow spec file.

#### setup-ts-deep-modules
- **Frontmatter:** "Wire dependency-cruiser into a TypeScript repo so each package is a deep module, with implementation hidden in subfolders and reachable only through its entry-point files. User-invoked." UI (the "User-invoked." in the description text is redundant).
- **Purpose:** Enforce Ousterhout deep modules mechanically in TS repos.
- **Shape enforced:** `src/packages/<name>/` with root files = public entry points (several allowed: `index.ts`, `client.ts`), any subfolder private (`lib/`, `tests/` by convention). Flat packages (no nesting). "Entry points, not a barrel." Layering left as commented stub.
- **Rules (all error):** entrypoint-boundary-from-app, entrypoint-boundary-across-packages (with `$1` back-reference for intra-package freedom), tests-through-entrypoints (tests may not deep-import even their own package), tests-folder-is-private, no-circular.
- **Steps (each with "Done when"):** 1 detect package manager / packages root / existing config (merge, never overwrite); 2 install dependency-cruiser; 3 copy bundled `dependency-cruiser.config.cjs` -> `.dependency-cruiser.cjs`, set `PACKAGES_ROOT`; 4 add `lint:boundaries` and fold into the umbrella check (don't touch tsconfig/aliases); 5 scaffold `example/` package; 6 **prove the rules bite**: pass, add deep import -> must fail with `tests-through-entrypoints`, revert -> pass; 7 write `<packages-root>/README.md` (discourage barrels) and add a one-line **context pointer** from `CLAUDE.md`/`AGENTS.md`.
- **Artifacts:** config file, npm script, example package, packages README, pointer line.
- **Links:** "call the Skill tool with codebase-design" (correct convention).
- **Harness:** neutral; Node/TS.
- **Distinctive:** proof-by-mutation as the completion criterion; depth-based public/private rule needs no config edits for new folders; reference file bundled beside SKILL.md.
- **Weaknesses:** Opinionated single layout (`src/packages`, flat); JS/TS only; layering unimplemented. Most mature-looking of the in-progress set.

#### software-factory (+ 5 reference files)
- **Frontmatter:** "Shared language for designing a software factory: the tasks it runs and the services it plugs into." UI, but **no `agents/openai.yaml`** (invariant violation; Codex would treat it as implicitly invocable).
- **Purpose:** A glossary/reference skill used *alongside* a grilling session to design an agent system that turns tickets/PRs/schedules into merged code on remote infra.
- **Glossary (with _Avoid_ lists):** **Task** (kind of work, defined once, run many: review, explore, implement, ratchet; avoid job/workflow/action), **Trigger**, **Run** (one execution on one runner; "A run never waits for a human"; avoid session), **Runner** (disposable machine; memory lives only in tracker, git host, orchestrator; avoid server/sandbox), **Ticket tracker** (the factory's human interface), **Ticket source** (feedback button, monitor, error tracker), **Git host**, **Orchestrator** (avoid dispatcher/scheduler/control plane), **Observability platform** (optional).
- **Design method:** start from the user's problem, not the factory (-> EXAMPLE-TASKS.md). **Start slow:** "Accelerators without brakes make a slop cannon." Three brakes: automated checks, automated review (cold diff read), human review. One trigger at a time, throttled (1 in 10 bug reports, daily clock), cap loops at a few tries. **Fill every slot**: table of three designs (All on GitHub / Linear tickets / Own tracker). "Buy the services and build the tasks." **Question every task**: what triggers it, what it does/reads/writes, what it triggers next, where a human re-enters, what stops two runs duplicating work; for ticket sources, what stops duplicate tickets. Done when every slot names a product (or deliberate none) and every task answers every question.
- **EXAMPLE-TASKS.md:** problem-grouped tasks: Explore (triage), Implementer (draft PR), Automated review, Rework (capped), Decompose (spec -> dependent tickets; implementer self-chains through the frontier), **Ratchet** (daily: take one file off a lint-exception list), feedback button and monitor as ticket sources, Fix (factory's own failed runs; never chains; always human review), Architecture (nightly scan -> one ticket), Retro (1 in 10 merged PRs -> PR against factory instructions).
- **TICKET-TRACKERS.md / GIT-HOSTS.md / RUNNERS.md / OBSERVABILITY-PLATFORMS.md:** dated surveys ("Surveyed 2026-10, and not guaranteed to be up to date"), each: types with "Pick it when", starting-point links, "Researching further" questions that decide the slot, where answers live (primary sources), what goes stale fastest, durable gotchas. Notable gotchas: `GITHUB_TOKEN` events start no new workflow runs, so use a GitHub App identity from day one; gates often paywalled; rate limits per identity; suite trackers = two event streams; native agents may read tickets only at assignment. Runners table: CI runner / microVM API / bundled agent platform / bring-your-own worker / own VPS, split by who owns the agent loop vs the machine. Observability: five hooks (harness OTel, platform push, SDK wrapper, hook plugin, gateway).
- **Links:** grilling (implied, "Call it alongside a grilling session"); conceptually mirrors to-spec/to-tickets/code-review/retro/improve-codebase-architecture as factory tasks.
- **Harness:** neutral; mentions Claude Code/Codex/Copilot/Cursor products as runner options.
- **Distinctive:** progressive disclosure (SKILL.md ~100 lines, four surveys on demand); survey-then-research-yourself pattern with staleness labelling; brakes-before-accelerators framing; ratchet task. Closest thing in Matt's repo to an AFK/automation story.
- **Weaknesses:** newest (last commit); surveys will rot (acknowledged); missing openai.yaml; not yet in any flow/router.

#### writing-fragments / writing-shape / writing-beats (writing trio)
Shared pattern: **explore vs exploit** split; markdown file as state; re-read file from disk before every write; preserve user edits absolutely; ask save path once and remember; never write ahead. Uses `<what-to-do>` / `<supporting-info>` XML-tag layout (unusual in this repo).

- **writing-fragments** ("Writing, explore: mine raw fragments, no structure yet." UI). Grilling that mines **fragments** (sharp sentence, claim, vignette, half-thought, quote, complaint) and appends silently to one file separated by `---`, single H1 working title, no headings/tags/metadata. Prize fragment: the **leading word** (a coinage like "tracer bullets", "fog of war") because it later shapes structure and title. Model: "the novelist's diary".
- **writing-shape** ("Writing, exploit: shape raw material into an article, paragraph by paragraph." UI). Pile is read-only; output to separate article file. Loop: read pile -> establish **prerequisites** (grounded concepts) -> 2-3 candidate openings, each a different thesis -> grow block by block, arguing format (prose vs list, inline vs callout, table vs repeated structure, quote vs paraphrase, code block vs inline) -> append each agreed block. "Grilling inverted": pushback moves ("If I cut this, what breaks?"). Gaps named explicitly ("give me one now or we cut this section").
- **writing-beats** ("Writing, exploit; assemble raw material into a journey of beats, grounding each term before a beat leans on it." UI). Choose-your-own-adventure: prerequisites -> 2-3 starting beats (each notes what it grounds) -> write only the picked beat -> re-read -> 2-3 reachable next beats -> loop to natural end. **Grounding** is the core model: a beat *requires* grounded concepts and *grounds* new ones; keep a running grounded list; the lever is prerequisite vs introduced.
- **Links:** grilling (by concept, not Skill tool call); the three form a pipeline fragments -> (shape | beats). beats and shape are alternative exploit skills sharing a duplicated Grounding section.
- **Harness:** neutral.
- **Weaknesses:** Grounding text duplicated between shape and beats (repo normally keeps one source of truth). Bucket README descriptions don't match frontmatter wording. Personal authoring tools (Matt writes articles); replacement for removed `edit-article`.

### misc/ (frozen bucket)

README: "Tools I keep around but rarely use, not promoted in the plugin." SCOPE.md: "frozen and unmaintained. Every issue is closed." `.out-of-scope/frozen-misc-skills.md` lists known unfixed bugs. All four are **MI** with old-style "Use when..." descriptions; openai.yaml has interface only, no policy. Not linked by `link-skills.sh`.

#### git-guardrails-claude-code
- **Description:** "Set up Claude Code hooks to block dangerous git commands (push, reset --hard, clean, branch -D, etc.) before they execute. Use when ..."
- **Workflow:** ask scope (project `.claude/settings.json` vs global `~/.claude/settings.json`); copy bundled `scripts/block-dangerous-git.sh` to `.claude/hooks/` and chmod; merge a `PreToolUse` hook with `matcher: "Bash"` (don't overwrite settings); offer to customise patterns; verify by piping `{"tool_input":{"command":"git push origin main"}}` -> expect exit 2 + BLOCKED on stderr.
- **Script:** reads stdin JSON with `jq`, greps command against patterns (`git push`, `reset --hard`, `clean -f[d]`, `branch -D`, `checkout .`, `restore .`, `push --force`); exit 2 blocks.
- **Harness:** Claude Code hooks, bash, jq.
- **Known weaknesses (recorded, won't fix):** bypassed by git global options (`git -C dir push`, #301); fails open without jq and misses spellings (#898); no stated benefit over built-in deny rules (#465). Substring grep also has false positives.

#### migrate-to-shoehorn
- **Description:** "Migrate test files from `as` type assertions to @total-typescript/shoehorn. Use when ..."
- **Content:** why (`as` in tests is bad), install, patterns: big objects -> `fromPartial()`, `as Type` -> `fromPartial()`, `as unknown as Type` -> `fromAny()`, `fromExact()` table; checklist workflow incl. grep for `" as [A-Z]"` in test files, then typecheck. "Test code only."
- **Nature:** promotes Matt's own library. npm-only install command. Narrow.

#### scaffold-exercises
- **Description:** "Create exercise directory structures with sections, problems, solutions, and explainers that pass linting. Use when ..."
- **Content:** naming `XX-section/XX.YY-exercise/`, variants `problem/ solution/ explainer/`, non-empty `readme.md`, `main.ts` when code; validate with `pnpm ai-hero-cli internal lint`; `git mv` for renumbering; worked example.
- **Nature:** private to Matt's course tooling (ai-hero-cli). Not useful outside his repos.

#### setup-pre-commit
- **Description:** "Set up Husky pre-commit hooks with lint-staged (Prettier), type checking, and tests in the current repo. Use when ..."
- **Workflow:** detect package manager; install husky/lint-staged/prettier; `npx husky init`; write `.husky/pre-commit` (lint-staged, typecheck, test; omit missing scripts and tell user); `.lintstagedrc` `{"*": "prettier --ignore-unknown --write"}`; `.prettierrc` only if missing; verify checklist; commit as smoke test.
- **Nature:** generic JS tooling recipe. Known typo issue (#14) unfixed. Note `retro` (promoted) now covers "mechanical violation -> deterministic check (pre-commit hook, lint rule, CI)", superseding the need.

---

## 2. Repo conventions

### Buckets (`skills/<bucket>/<skill>/SKILL.md`)
- `engineering/` (20 skills) and `productivity/` (7) are **promoted**: shipped in plugin, listed in top-level README, docs page each. "the Claude Code plugin ships exactly the promoted set".
- `misc/`: "kept around but rarely used, not promoted". Frozen.
- `in-progress/`: "beta: public on purpose, feedback wanted, not shipped in the plugin".
- `deprecated/`: now empty: "a retired skill is deleted, and the changeset that removes it names whatever replaced it."
- `personal/` bucket existed, removed in 1.2.0 (ADR 0002 still mentions it; stale).
- Graduation = move folder into a promoted bucket + plugin.json entry + README entries + docs page + `ask-matt` route + changeset (minor bump). Seen for wayfinder, code-review (renamed from review), to-questionnaire, wizard, implement-spec, pr, retro.

### Skill folder layout
- `SKILL.md` with frontmatter `name`, `description`, optional `disable-model-invocation: true`, optional `argument-hint`. Descriptions must be valid YAML (quote if a colon-space appears; an unquoted colon broke skills.sh discovery for six skills, #911).
- `agents/openai.yaml` beside every SKILL.md: `interface.display_name`, `interface.short_description`, and for UI skills `policy.allow_implicit_invocation: false`. "Keep the two in sync."
- Reference files live inside the owning skill (UPPERCASE.md like `EXAMPLE-TASKS.md`, `PHASE-BOUNDARIES.md`, `DESIGN-IT-TWICE.md`, `SKILL-MECHANICS.md`; bundled assets like `dependency-cruiser.config.cjs`, `scripts/*.sh`, `template.sh`). Other skills reach them by calling the Skill tool on the owner, "not by linking across folders".
- Common body patterns: steps with "**Done when:**" criteria; leading words in bold; _Avoid_ synonym lists in glossaries.

### Invocation rules (`.agents/invocation.md`)
- UI description is human-facing: "Strip trigger lists". MI description is model-facing with "Use when..." triggers.
- MI test: "could the model usefully reach for this autonomously?"
- "A user-invoked skill may invoke model-invoked skills, but never another user-invoked one." For a UI precondition: "tell the user to run `/setup-matt-pocock-skills`".
- Cross-skill call phrasing: "Call the Skill tool with \"grilling\"" (no leading `/`, harness-neutral); two skills = two calls.
- Reading GLOSSARY.md passively is a prose pointer; only active term-sharpening is `domain-modeling`.

### Other repo-wide rules (CLAUDE.md; `AGENTS.md` is a symlink to it)
- "No em-dashes anywhere in this repo's prose" (rewrite, never blind-substitute).
- "Every skill that dispatches a subagent says to start it with a fresh context window" (Codex forks by default).
- `ask-matt` is the router: on any add/rename/remove, update it, else "a router that lies".
- Install wording copied verbatim from `.agents/install-block.md` ("One install story, one wording").
- Run `claude plugin validate . --strict` after touching either manifest.
- Bucket READMEs: promoted ones grouped User-invoked / Model-invoked; non-promoted flat.
- Docs pages (`docs/<bucket>/<skill>.md`, published at `aihero.dev/skills-<name>`) per `.agents/writing-docs.md`: no H1, absolute links only, no install commands, never name the author, sections What it does / When to reach for it / [Prerequisites] / free-form / Common questions / It's working if / Where it fits; questions mined from real issues/wiki, "count stays honest to the evidence"; link AI Coding Dictionary terms on first use.

### ADRs (`.agents/adr/`)
- 0001: setup pointer only in hard-dependency skills (to-tickets, to-spec, triage); soft-dependency skills just say "the project's domain glossary".
- 0002: ship as Claude Code plugin (see Packaging).

### Glossary (`GLOSSARY.md`)
- **Issue tracker** (GitHub, Linear, local `.scratch/` markdown; avoid "backlog manager/backend"), **Issue** (avoid "ticket" except quoting external systems or a **Decision ticket**), **Decision ticket** (wayfinder child issue holding a question), **Triage role** (canonical label like `needs-triage`, `ready-for-afk` mapped via `docs/agents/triage-labels.md`). Note software-factory deliberately uses "ticket tracker" instead, a vocabulary split inside Matt's own repo.

### Scope and contributor rules
- SCOPE.md bar: (1) **Observed failure**: "A hypothetical improvement ... does not clear this part." (2) **Fits the philosophy**: not in `.out-of-scope/`, not "a config option, a harness-specific branch, or a tweak to suit one person's workflow."
- "If the behaviour composes from existing skills, it does not get a new one." New skill proposals/contributions are closed.
- `.out-of-scope/` decisions (one file per rejected concept, with prior-request issue numbers): frozen misc; no renames for harness name collisions (use `/mattpocock-skills:<name>` namespacing); only GitHub/GitLab/local-markdown trackers first-class (others via "Other" prose in setup); no native question tool (AskUserQuestion) for grilling; no question caps; no setup verify mode; no subagent-recursion guards ("The harness should be responsible"); retro always loads writing-for-agents.
- CONTRIBUTING: PRs collaborators only; AI-written issues must be one problem, one screen, "Repro first", "No pasted specs".
- GitHub automation: every new issue gets `needs-triage`; `needs-info` auto-closes after 14 days; issue forms require version, harness, model+effort.
- `docs/agents/triage-labels.md`: five canonical roles `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` mapped 1:1 here (this is the file `setup-matt-pocock-skills` emits into user repos; the repo dogfoods it).

### Versioning
- Changesets (`.changeset/*.md`, one per change, `"mattpocock-skills": patch|minor|major`), changelog via `@changesets/changelog-github`. Release workflow on push to main opens a "chore: version skills" PR running `npm run version` = `changeset version` + `scripts/sync-plugin-version.mjs`.
- Whole repo is one version (1.3.2). Major = breaking renames/removals (1.0.0); minor = graduations, new skills, renames (1.1, 1.2, 1.3); patch = behaviour fixes.

### Scripts (read only)
- `link-skills.sh`: dev-only ("not a supported installer"). Finds every `SKILL.md` except under `deprecated/` and `misc/` (so **in-progress is linked**), and symlinks each skill dir by **basename** into `~/.claude/skills` and `~/.agents/skills` (Codex/Agent Skills). Bails if the dest dir is itself a symlink into the repo; replaces non-symlink dirs. `git pull` then updates installs. Flat basename namespace means skill names must be unique across buckets.
- `list-skills.sh`: prints sorted relative paths of every `SKILL.md` (all buckets).
- `sync-plugin-version.mjs`: copies `package.json` version into `.claude-plugin/plugin.json` by regex (keeps formatting); `--check` exits 1 on drift.

---

## 3. Direction of travel

From CHANGELOG (1.0.0 -> 1.3.2) and in-progress contents:

1. **Consolidation over growth.** Repeated removals and merges: caveman, zoom-out, write-a-skill, ubiquitous-language, design-an-interface, qa, request-refactor-plan, edit-article, obsidian-vault, resolving-merge-conflicts, to-issues/to-plan merged into to-tickets, to-prd -> to-spec. New-skill contributions closed. Reusable primitives extracted (grilling, codebase-design, domain-modeling) and orchestrators lean on them.
2. **From single session to multi-agent, long-horizon orchestration.** grilling went round-by-round with background research subagents; wayfinder (multi-session maps on the tracker); implement-spec (task-graph frontier, parallel implementers in worktrees, integration branch, fresh implementer per ticket); now chief-of-staff (persistent DRI session + wiki memory + retro sampling) and software-factory (fully AFK runs on remote runners triggered by tracker/git events). claude-handoff uses `claude --bg`. Trend: Matt is moving from "human drives each skill" to "agents run tasks, humans re-enter via the tracker".
3. **Environment over code.** retro graduated (fix the agent's environment: checks, standards, steering files); chief-of-staff's "pit of success" and "no workarounds"; software-factory's brakes and ratchet task; setup-ts-deep-modules turns design taste into a failing lint rule ("a config that doesn't fail on a violation is worthless"). Deterministic checks preferred over prose standards.
4. **Harness neutrality and multi-harness distribution.** openai.yaml for Codex (1.2.0), "call the Skill tool" phrasing without `/`, dropping Claude-specific tool names (1.2.3), fresh-context subagent rule for Codex, managed installs on Codex/Copilot/VS Code (2026-10). Harness-specific items (claude-handoff, git-guardrails-claude-code) stay out of the promoted set.
5. **Vocabulary discipline.** Leading words everywhere (frontier, seam, deep module, tracer bullet, destination, fog of war, decision ticket, brief, push right, ratchet); glossary renamed CONTEXT.md -> GLOSSARY.md (1.3.0); em-dash purge; writing-for-agents broadened from skills to all agent-read docs.
6. **Writing as a second track.** The writing trio (explore/exploit, grounding) suggests a future productivity sub-flow for authoring articles, replacing edit-article.
7. **Personal automation.** loop-me points at delegating life loops (workflows, triggers, checkpoints), the non-code sibling of software-factory.

Likely next graduations: setup-ts-deep-modules (mature, step/Done-when shape), chief-of-staff (active changesets), software-factory (just landed). claude-handoff likely stays beta because it is harness-specific.

---

## 4. Packaging

### How a user installs (canonical, from `.agents/install-block.md`)
| Agent | Command | Updates |
| --- | --- | --- |
| Claude Code | `claude plugin install mattpocock-skills@claude-plugins-official` | auto (official marketplace, listing pins a git **sha**, so releases reach users when Anthropic's pin moves) |
| Codex | `codex plugin marketplace add mattpocock/skills` then `codex plugin add mattpocock-skills@mattpocock` | auto at startup |
| Copilot CLI | `copilot plugin marketplace add mattpocock/skills` + `copilot plugin install mattpocock-skills@mattpocock`, plus one-time `extraKnownMarketplaces` with `autoUpdate: true` in `~/.copilot/settings.json` | auto after opt-in |
| VS Code | "Chat: Install Plugin From Source" with the repo URL | daily |
| Gemini CLI | `gemini skills install <repo>.git --path skills/engineering` and again for `skills/productivity` | manual |
| Others (Cursor, opencode, devin, windsurf, amp, pi) | `npx skills@latest add mattpocock/skills -a <agent>` (skills.sh copies editable files) | manual: `npx skills@latest update`, re-run `add` for new skills |
| One skill (incl. in-progress, misc) | `npx skills@latest add mattpocock/skills --skill=<name>` | manual |

"The two routes are exclusive": plugin + skills.sh gives every skill twice. After install, the user runs `/setup-matt-pocock-skills` once per repo (writes `docs/agents/issue-tracker.md`, `triage-labels.md`, domain-doc layout, and a pointer block in CLAUDE.md/AGENTS.md).

### Manifests
- `.claude-plugin/plugin.json`: name `mattpocock-skills`, version (synced from package.json), metadata, and an explicit **`skills` array of 27 directory paths** (only promoted buckets). Codex now accepts the array and falls back to `.claude-plugin/` when there's no `.codex-plugin/`; Copilot reads the same.
- `.claude-plugin/marketplace.json`: single-plugin marketplace named `mattpocock`, `source: "./"`. No version field.
- No `.cursor-plugin/`. Cursor users go through skills.sh. (By contrast, the cursor-plugins repo root has both `.claude-plugin/` and `.cursor-plugin/`, and `pstack/` has `.cursor-plugin/plugin.json` plus a top-level `plugin.json`, so pstack is distributed as a Cursor plugin inside a multi-plugin marketplace repo.)
- Skills invoked namespaced in Claude Code as `/mattpocock-skills:<name>`.

### Hard-won constraints recorded in ADR 0002 (relevant to us)
- Codex **drops symlinks** when copying a plugin into its cache, so a curated directory of symlinks arrives empty.
- Codex used to accept only one `skills` path string (fixed by 2026-10).
- Gemini `--path` takes one directory and doesn't read `.claude-plugin`, so a bucketed layout needs one install per bucket; a Gemini extension "would need a flat `skills/<name>/` layout".
- skills.sh and agents' own repo installers (`amp skill add`, `pi install git:`) discover **every** SKILL.md in the repo, including misc/in-progress. Buckets don't hide anything from them; only the plugin manifest curates.
- Plugin `version` must change for managed installs to update.

### Implications for a merged set
1. **One plugin, explicit skills array** in `.claude-plugin/plugin.json` is the most portable curated route (Claude Code, Codex, Copilot, VS Code all read it). Add a `.cursor-plugin/plugin.json` for Cursor (pstack's format) pointing at the same directories. No symlinks to curate: Codex drops them; use real directories.
2. **Namespacing changes.** A new plugin name changes invocation from `/mattpocock-skills:x` and `pstack`'s namespace to `/<merged>:x`. Any skill text that names a sibling by plugin namespace must be rewritten. Bare skill names must be unique across both sets (flat installs via skills.sh / link-skills.sh key on folder basename; collisions like `handoff`, `code-review`, `tdd`, `research` are likely across Matt and pstack and need resolving before merge).
3. **Keep the dual-harness invocation metadata.** Every skill needs `agents/openai.yaml`; UI skills need both flags in sync. pstack skills will need these added if they lack them.
4. **Relative-path skill loading is fragile.** chief-of-staff's `../retro/SKILL.md` works only in flat installs. In a merged plugin with buckets, either flatten `skills/<name>/` or use Skill-tool calls (which requires the target to be model-invoked).
5. **If the merged repo keeps buckets for beta/frozen skills**, they'll still leak through skills.sh; ship them in a separate repo or accept that.
6. **Version sync**: copy Matt's changesets + `sync-plugin-version.mjs` pattern (single version, auto PR) so managed installs pick up releases; if also listing on `claude-plugins-official`, releases lag until the pinned sha moves.
7. **Per-repo setup dependency.** Matt's engineering flow depends on `/setup-matt-pocock-skills` output (`docs/agents/issue-tracker.md`, triage labels). A merged set needs a single setup skill that also covers whatever per-repo config pstack expects, and the hard-dependency pointer (ADR 0001) must name the new setup skill.
8. **Licensing/attribution**: both MIT; Matt already credits third parties per skill in `CREDITS.md` (e.g. `pr` credits Dex Horthy's `show-me`), a pattern to reuse for crediting both authors.
9. **The user already has Matt's plugin installed** in this environment (`mattpocock-skills:*` skills are listed in the session), and their global CLAUDE.md refers to `implement-spec`, `code-review`, `grilling` by bare name. Renaming in the merge would break those rules; keep Matt's names or update the user's CLAUDE.md.
