# Catalog: what the plugin ships and where each skill comes from

This file is the contract for the port. It fixes every skill name, its source, its invocation mode, and the changes it needs. [analysis.md](analysis.md) holds the reasons. Upstream snapshots live in `upstream/`, at the commits in [upstream/UPSTREAM.md](../upstream/UPSTREAM.md).

The tables use these keys:

- `M:` path under `upstream/mattpocock-skills/skills/`
- `P:` path under `upstream/pstack/skills/`
- `U:` the user's own skill under `~/.claude/skills/`
- `A:` path in [UditAkhourii/adhd](https://github.com/UditAkhourii/adhd) at commit `47beee2`, with no copy in `upstream/`
- `B:` path in [bostonaholic/skills](https://github.com/bostonaholic/skills) at commit `0d9d286`, with no copy in `upstream/`
- **user** means `disable-model-invocation: true`: only a person types it. **model** means the agent and other skills can reach it with the Skill tool.

Plugin name: `pmatt-stack`. A person types `/pmatt-stack:<skill>` in Claude Code and `$pmatt-stack:<skill>` in Codex.

## Scope rules

- Claude Code and Codex, on Windows only. Scripts run in Git Bash. Drop every Cursor branch.
- Write each skill in Claude Code's terms. `skills/pmatt-rules/codex.md` is the one place that translates those terms for Codex. When a skill uses a Claude Code feature that `codex.md` does not translate, add the Codex equivalent there, and keep Codex branches out of the skill.
- Give each **user** skill an `agents/openai.yaml` that sets `allow_implicit_invocation: false`, because Codex ignores `disable-model-invocation`. Drop `agents/openai.yaml` from every **model** skill.
- Stable skills only. Matt's `in-progress/` and `misc/` buckets are out. pstack's `orchestrate` playbook is out.
- Models: `opus` or `sonnet`, with an effort. Never `haiku`.
- `writing-files` is the user's own skill, moved here from `~/.claude/skills/` so a headless run can load it. Keep no second copy there.
- `feature-map` lives in [its own repo](https://github.com/SValab/feature-map) and is installed in each product repo at `.claude/skills/feature-map/`. Skills here call it by name and never copy it. `feature-map` owns the feature map: features, rules, outcomes, evidence, and actions. `verify-<app>` owns running the app.
- No skill here names another project, its tools, or its harness.
- The user's global `end-with-report` hook shapes every final reply. The router's reply rules defer to it.
- ponytail is uninstalled. The laziness voice is the `laziness-protocol` principle.

## Skills (49)

### Entry points

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `pmatt-mode` | user | P:poteto-mode, P:in-your-own-words, M:engineering/ask-matt | The router. See [Router](#router). Its first step loads `pmatt-rules`. |
| `pmatt-rules` | model | P:poteto-mode, P:in-your-own-words, the "No AI slop" section of `~/.claude/CLAUDE.md` | The rules every run shares, as one short list: how to reach another skill, the restate rule, the triggers that apply outside a playbook, the citation contract, Autonomy with the headless rule, and the comments rule. A trigger whose skill's own description already says when to call it has no entry. The `writing-files` entry follows the user's global list: one pass per commit, and working files get none. `check-skills` fails a listed skill whose first step does not load `pmatt-rules`, a skill that uses a Claude Code term and never leads a Codex reader to `codex.md`, and a skill outside `pmatt-rules` that holds one of its rule sentences. |
| `pmatt-help` | user | M:engineering/ask-matt, P:poteto-help | One help skill that names the next skill and never starts work. Matt's flow map plus pstack's close-calls table. It opens the SKILL.md of any skill it recommends before it describes it. It says that user-invoked skills are installed even though the agent cannot call them. It names `feature-map` for questions about what the product does. |
| `setup-pmatt-stack` | user | M:engineering/setup-matt-pocock-skills, P:setup-pstack | Keep the tracker, labels, and domain docs from Matt's setup. Drop pstack's model-rule writer (the router's `references/models.md` holds the roles). Keep the offer to run `create-verification-skill`. Replace every heredoc in the tracker templates with "write the body to a file, then `--body-file`". If the repo has no app that starts yet, skip the offer and say that `implement-spec` creates the `verify-<app>` skill once the app first starts. Exploration checks for the `feature-map` skill. The offer to run `create-verification-skill` needs that skill. Section D asks whether the repo is a hub. In a hub, it writes `docs/agents/workspace.md` from the skill's seed template and adds `.worktrees/` to the hub's `.gitignore`. It writes nothing into a code repo. Section E asks for a scope record and writes `docs/agents/scope.md` from the skill's seed template. |
### Planning and building (Matt's chain)

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `wayfinder` | user | M:engineering/wayfinder | Rename references. Name `idea-refine` as the diverge step. Before the first question on a ticket, introduce the ticket to a user who has no context: the destination, what the ticket decides, the decisions it builds on, and what it unblocks. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. In a headless run, a HITL ticket returns its first question and stops, and a missing tracker takes the local-markdown default. Research subagents keep the default type. When `idea-refine` ran, its Destination is the map's destination, and the breadth-first grill asks only what its parts miss. |
| `to-spec` | user | M:engineering/to-spec | Stop putting `ready-for-agent` on the parent spec. Only tickets get it. With a `.feature-map/`, record the spec's features, rules, and outcomes as `proposed`. Back the approved intent with a stakeholder confirmation, because the map takes no evidence from documents. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. In a headless run, it stops at the feature list and writes no stakeholder confirmation. |
| `to-tickets` | user | M:engineering/to-tickets | Every acceptance criterion must be falsifiable: name the command, test, or observation that fails it. A criterion that only the running app can show names the user journey that fails it. Place the first drivable ticket as early as the blocking edges allow, keep it thin, give it a criterion that a `verify-<app>` skill exists and its proof run passes, and give each surface its own. Name the first drivable ticket below the ticket list. When a ticket depends on a component outside this repo, write its criteria against this repo's side of the seam. Put the claim that only the full system can prove on a Needs line, which never blocks the ticket. A missing seam gets a prefactor ticket. With a `.feature-map/`, a criterion that only the running app can show also names its outcome. In a hub, each ticket names one code repo on a `Repo:` line. A change across two code repos becomes one ticket per code repo, joined by a blocking edge. The code repos that the workspace doc lists are part of the project, not components outside it. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. In a headless run, the quiz returns the breakdown and its questions and stops. |
| `implement` | user | M:engineering/implement, P:poteto-mode/playbooks/feature.md, refactoring.md | Matt's order: fetch the ticket and its spec, build with `tdd`, run the ticket's test files and the static checks, commit, run `code-review` against the pre-ticket commit, commit the fixes, then run the full suite once. Shared material lives in `references/`, which `implement-tickets-sequentially` also reads: the verification of criteria only the running app shows, the hub, the PR, and the strength table. A blocking finding that cites a written rule a script can decide gets a check. Load `pmatt-rules` first. |
| `implement-spec` | user | M:engineering/implement-spec, the former "Implementing a spec" section of `~/.claude/CLAUDE.md`, which now lives only in this skill, P:poteto-mode/playbooks/autopilot-full.md | Matt's task graph on one integration branch, with a `code-review` per ticket and one fresh fixer, the stop rule, and a merger subagent on conflict. Ready tickets merge in batches of up to four, and `scripts/merge-ticket.mjs finish` runs the full suite once per batch, and bisects to the breaking ticket when the suite fails. A conflicting ticket, once a merger merges it, finishes as a batch of one. `scripts/heavy-gate.mjs` is one gate per machine, and every agent starts its heavy runs through it. The gate starts heavy runs in arrival order while their declared cores fit in the machine's cores minus two. After each batch, `finish` runs the confirm command that moves the formal skills' sync commits, which ticket branches never move. Step 2 times the suite, and a suite over five minutes is made fast before the fan-out. Step 9 runs the formal skills' deep tier once. The run log (`scripts/run-log.mjs`) records agents, merges with their minutes, and the rules that reviews cite. When a rule reaches two citations, a check is added. `scripts/tick.mjs` ticks tickets in place of a subagent. Briefs and case-specific steps (hub, verification skill, verifier, PR, consolidation, check) live in `references/`. A verifier drives every criterion only the running app shows through `verify-<app>`. Load `pmatt-rules` first. Code-writing subagents run as `pmatt-stack:pmatt-agent`. |
| `implement-tickets-sequentially` | user | U:implement-tickets-sequentially | Copy with `ticket.md`, which builds one ticket the way `implement` does and reads the same `references/`. The parent branches first, opens one PR at the end, and adds a check when a rule appears in a second report's `Rules cited`. Both files load `pmatt-rules` first. The per-ticket subagent runs as `pmatt-stack:pmatt-agent`. |
| `triage` | user | M:engineering/triage | Rename references. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. Agent briefs use falsifiable criteria with `Fails when` clauses, Needs lines, and a `Repo:` line in a hub, so `implement` reads them as it reads `to-tickets` tickets. |
| `idea-refine` | model | U:idea-refine, A:skills/adhd | Copy with its three reference files. Diverge runs one isolated `sonnet` branch per lens and an `opus` critic that scores novelty, viability, and fit and flags traps. Add adhd's 15 frames to `LENSES.md`. The Frame step calls `defining-problems`. Skip `defining-problems` when the user already confirmed a problem statement. Load `pmatt-rules` first. |
| `defining-problems` | model | B:skills/productivity/defining-problems | Build on `grilling`: its rounds, question format, and classifier replace the source's copies. A measurement that settles the current state is a fact. The agent runs it rather than routing it to `prototype`. When another skill calls this one, hand back the confirmed statement. Otherwise, name `idea-refine`, `wayfinder`, and `to-spec` as next steps in place of `writing-technical-design-docs`. Drop `agents/openai.yaml`. |

### Deciding and designing

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `grilling` | model | M:productivity/grilling, the former "Grilling" section of `~/.claude/CLAUDE.md`, which now lives only in this skill, P:principle-never-block-on-the-human | Bake in the Decide/Ask split. Before any question, classify it: a fact (the agent finds it), an experiment (route to `prototype`), or a decision (Ask, or Decide when you would bet on your answer). Load `pmatt-rules` first. Its classify row replaces the copied classifier. Grilling keeps the fact-finding subagent, of the default type, the experiment route to `prototype`, the Decide/Ask split, and its plain-text questions. In a headless run, it returns its first round and stops. Decide only a reversible call. A one-way door is an Ask. |
| `grill-me` | user | M:productivity/grill-me | Rename references. |
| `grill-with-docs` | user | M:engineering/grill-with-docs | Rename references. |
| `domain-modeling` | model | M:engineering/domain-modeling | Add a rule against glossary bloat: a term earns an entry only when two people or two files used it two ways. |
| `codebase-design` | model | M:engineering/codebase-design, P:principle-exhaust-the-design-space | Fold pstack's `exhaust-the-design-space` principle into DESIGN-IT-TWICE: one constraint per runner. |
| `architect` | model | P:architect, M:engineering/codebase-design | Lauren's short form, in Matt's vocabulary (seam, interface, depth, deletion test), calling `codebase-design`. The user checkpoint applies only to one-way doors. Stays model-invoked, where Lauren made it user-invoked. Load `pmatt-rules` first. |
| `improve-codebase-architecture` | user | M:engineering/improve-codebase-architecture | Add a "report only" mode that writes the survey and stops. Load `pmatt-rules` first. |
| `prototype` | model | M:engineering/prototype, P:poteto-mode/playbooks/prototype.md, P:principle-experience-first, P:principle-exhaust-the-design-space | Add: a prototype replaces a question to the human when an experiment can settle it. Variants sit behind one switcher. Propose a variant the user did not ask for. |
| `arena` | model | P:arena, M:engineering/codebase-design/DESIGN-IT-TWICE.md | Add Matt's one constraint per runner. Runners on `sonnet`, judge on `opus`. Say that every panel is one model family. Its first step loads `pmatt-rules`. Runners are `pmatt-stack:pmatt-agent`. The judge stays `Explore`. |

### Understanding

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `how` | model | P:how | Lauren's one-file form. With a `.feature-map/`, start from `fmap find`, and send product questions to the `feature-map` skill's Investigate mode. Stays model-invoked. Load `pmatt-rules` first. |
| `why` | model | P:why | Lauren's one-file form. Stays model-invoked. Load `pmatt-rules` first. |
| `research` | model | M:engineering/research, P:why | Add one line: a research subagent never spawns another research subagent. Put each claim in a confidence tier. Load `pmatt-rules` first. The background agent keeps the default type and loads `pmatt-rules`. |
| `wait-what` | user | M:productivity/wait-what | Rename references. Replaces pstack's `bro`. |
| `handoff` | user | M:productivity/handoff | Write the handoff to `.scratch/handoff.md` in the repo, not the OS temp folder. Keep Matt's dated opening line. |

### Code, tests, and debugging

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `tdd` | model | M:engineering/tdd, P:tdd, P:principle-test-behavior-not-implementation | One merged skill on Matt's base. The test must fail for the intended reason. Prefer no new test over a bad test. Slices follow behaviours, never layers, and `slice.mjs` records each red and green run and refuses a slice when more than 30 lines of code came before its test. One behaviour, one test: search the existing tests first, prefer a table row, and test at the seam the repo's test plan gives. `test-plan.md` holds the plan's layout, its defaults, and how to keep a suite fast. Matt's seam agreement is a gate again: a new seam needs the user's yes. Use exact assertions. The test plan gives each seam a test size modeled on Google's (small, medium, large), each with a time limit, and names a Mutation run on the changed lines for review. `test-plan.md` also says to build read-only fixtures once per run and to test time limits on a fake clock. While building, run what the change reaches. After green, tidy only within the `garden-within-the-diff` limits, in `Tidy:` commits. |
| `consolidate-tests` | model | new | Shrinks a suite while it still catches the same breaks: merges tests that differ only in input, drops a rule restated at outer seams, moves logic tests to function tests, and replaces source-text and mock-count tests. A test goes only after a surviving test fails on its break. `implement-spec` and `implement-tickets-sequentially` run it on the spec's diff, and a user can run it on a whole suite. Load `pmatt-rules` first. |
| `test-performance` | model | new, U:fast-test-suites | A guide to making a suite or a check command fast and steady: a symptom table, a page each for databases, clocks, processes, and the runner, a table of measured results that later runs add to, and scripts that stress a command, log connections that get no answer, and trace started processes. It calls `consolidate-tests` to prune and `diagnosing-bugs` for each failure. It takes in all of `fast-test-suites`. |
| `multi-machine` | model | new | One lead session runs headless jobs on other machines. `machine.mjs` sends a job as one folder over SSH, starts it, waits, and brings back its branch, report, and files. Its `place` command shares tickets over the machines by the user's priority and each machine's limits. `run-job.mjs` runs it there, and `slot.mjs` shares what a machine has a fixed number of. Its `exec` command runs one command, such as a full suite, on another machine and gives back its exit code, through `run-exec.mjs` there. The machines and their limits stay in the project's `docs/agents/machines.md`. `implement-spec` calls it when that file exists. |
| `diagnosing-bugs` | model | M:engineering/diagnosing-bugs, P:poteto-mode/playbooks/bug-fix.md, P:principle-fix-root-causes, P:principle-attack-the-premise | Matt's six phases. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. Reproduce through `verify-<app>` per the `pmatt-rules` row. Before the fix, read `fix-root-causes` (the guard-legitimacy test, "pattern, not instance") and `attack-the-premise` (the breaker after two failed fixes) in full, and write the failing regression test through `tdd`, or report the missing seam. Point the perf branch at `pmatt-mode`'s perf playbooks. The agent cannot run the HITL script, so the user runs it and the script writes `hitl-result.txt` for the agent to read. |
| `typescript-best-practices` | model | P:typescript-best-practices | Port. |
| `no-comments` | model | P:no-comments | `scripts/added-comments.mjs` lists the comment lines a diff adds, and Comment Sicko runs only when it lists any. Keep a comment that records a deliberate shortcut and its ceiling, and a comment the diff only moves. A headless run does not stop for an encoding offer. |
| `benchmark-checklist` | model | P:benchmark-checklist | Port. |
| `show-me-your-work` | model | P:show-me-your-work | Port. `log.sh` runs in Git Bash and records each row's author in a `by` column. `calls.js` lists each tool call in a transcript with its time. A row logged late passes that time to `log.sh --at`, and the transcript audit walks the list. |

### Review, verify, ship

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `code-review` | model | M:engineering/code-review | Matt's diff: `git diff --merge-base` plus untracked files. A review subagent never spawns another. In a hub, run git with `-C <worktree>`. Label each finding by the `garden-within-the-diff` kinds. A smell is never blocking. Duplicated Code needs three copies. Read `docs/agents/scope.md` and drop findings it rules out. The Spec axis checks the implementer's strength table and `## Done` list. A test that breaks the repo's `## Test plan` is blocking. A finding that asks for a test must name a break no current test catches. When the test plan has a Mutation run, it runs on the diff, and a mutant that survives on an added line is blocking. Load `pmatt-rules` first. |
| `interrogate` | model | P:interrogate | Port. The panel is one family, so vary constraint and tier and say so. Adversaries run as `pmatt-stack:pmatt-agent`, because they write repro code. Load `pmatt-rules` first. |
| `blast-radius` | model | P:blast-radius | Port. |
| `pr` | model | M:engineering/pr, P:poteto-mode/playbooks/opening-a-pr.md | One template: Why, Summary visual, What changed, Evidence, Merge danger (door and blast radius), Verification. Add pstack's commit and stack mechanics. Load `pmatt-rules` first, which runs `writing-files` on PR prose and opens Why with the goal restatement. Write the body to a file and pass `--body-file`. In a hub, open the PR with the command the workspace doc names, and link the PRs that the same change opens in other code repos. A build skill such as `implement-spec` may open a draft. A bug fix's failing test is a commit below the fix, in the same PR. Never rebase below a feature-map Synchronize commit. |
| `create-verification-skill` | model | P:create-verification-skill | The generated `verify-<app>` skill replaces `control-ui` and `control-cli`. For a web UI it may drive the built-in browser (`mcp__Claude_Browser__*`). For a feature that depends on a component outside this repo, the `verify-<app>` skill drives the feature with a fake at the seam. Its `Gotchas` section says what the fake cannot prove. The generated skill ships a harness that meets the `feature-map` contract and exports `launch()`, `doctor()`, and `stop()`. `create-verification-skill` adds a `CLAUDE.md` line that names the generated skill. The `feature-map` skill seeds the map and holds the actions. The Markdown feature files and their example are gone. A leased environment is a pool slot that the harness claims, resets, deploys to, and releases. For a leased environment, `launch()`, `doctor()`, and `stop()` keep their names and wrap the lease tool. In a hub, the `verify-<app>` skill lives in the hub, `launch({ commits })` deploys one commit per code repo, and `version(repo)` returns one code repo's commit. It migrates an older verify skill to the harness contract, and generates a CommonJS harness when the app's package is CommonJS. Load `pmatt-rules` first. |
| `maintain-verification-skill` | model | P:maintain-verification-skill | Port. Runs the `feature-map` skill's Synchronize mode first, then runs and imports every action. Its edit scope adds `.feature-map/`. In a hub, run the pass once per map, with `--source` set to a worktree of that map's code repo. Load `pmatt-rules` first. |
| `create-formal-verification-skill` | user | P:create-formal-verification-skill | Port. Name the toolchain: Node 22.18+, Java, TLC, and Git Bash or PowerShell. The coverage record lists repo-relative paths, because the build skills match it against `git diff --name-only`. In a hub, the generated `formal-*` skill lives in the hub and puts the code repo's name before each path. Name `implement-tickets-sequentially` among the build skills that run the check. Each model starts small (constants from 2, symmetry for interchangeable ids), and each config has a tier: `merge` configs finish cold in under two minutes, and `deep` ones run once per spec. The generated skill ships one check command. By default it runs the `merge` tier, and with `--deep` every config. It passes its worker count to the heavy gate as cores, and caches each verdict in the git common dir under a hash of its inputs. With `--confirm`, it moves the sync commit in `confirmed.txt`, and only when a covered or model file changed. Parallel branches leave the sync commit to the branch they merge into. |
| `maintain-formal-verification-skill` | user | P:maintain-formal-verification-skill | Port. On an `implement-spec` ticket branch, step 6 leaves the sync commit to the integration branch. Step 2 runs every config. Step 6 adds what an older skill lacks: the tiers, `confirmed.txt`, and the cores it passes to the gate. |
| `statechart` | model | P:statechart | Lauren's scripts, tests, and Lean corpus, with her Windows fixes (`kill.ts`, CRLF-safe line splitting) plus ours: a TypeScript `JAVA` wrapper run through Node, and `--out` onto an existing empty folder. The TLA+ path needs no Lean. Lean proofs, read from `references/lean.md`, need Lean v4.34.1 through elan. Stays model-invoked, run through `sh` with a Node fallback. |

### Learning and improving

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `retro` | user | M:engineering/retro, P:reflect | Matt's retro with Lauren's simplified `reflect`: no reviewer subagents, findings sorted into accepted, rejected, and backlog, applied only on the user's yes. Load `pmatt-rules` first. |
| `writing-for-agents` | model | M:productivity/writing-for-agents | Rename references. |
| `writing-files` | model | U:writing-files | Merges pstack `technical-writing` and `unslop`, with their latest diffs, cut to one short SKILL.md. `patterns.md` holds the detail. It is the house standard for any file people read. |
| `skill-descriptions` | model | U:skill-descriptions | Copy. Step 4 names this repo as the source copy. |
| `principles` | model | P:principle-* (24 files) | See [Principles](#principles). |

## Principles

The principles are one skill. `skills/principles/SKILL.md` holds the index, with one line per principle: when it applies, then the rule. `skills/principles/<name>.md` holds each rule in full. The skill has twenty-one principles:

`attack-the-premise`, `build-the-lever`, `encode-lessons-in-structure`, `experience-first`, `explain-the-number`, `fix-root-causes`, `foundational-thinking`, `garden-within-the-diff`, `guard-the-context-window`, `laziness-protocol`, `make-operations-idempotent`, `minimize-reader-load`, `model-in-data`, `never-block-on-the-human`, `outcome-oriented-execution`, `prove-it-works`, `redesign-from-first-principles`, `seam-discipline`, `separate-before-serializing-shared-state`, `sequence-verifiable-units`, `type-system-discipline`.

| Upstream | Becomes |
|---|---|
| `boundary-discipline` | `seam-discipline`, rewritten with seam and interface |
| `model-the-domain` | `model-in-data` (the name collided with `domain-modeling`) |
| `subtract-before-you-add` | merged into `laziness-protocol` |
| `migrate-callers-then-delete-legacy-apis` | merged into `outcome-oriented-execution` |
| `exhaust-the-design-space` | folded into `prototype` and `codebase-design` |
| `test-behavior-not-implementation` | folded into `tdd` |

The principle files also change in these ways:

- Restore the core rule in the bodies that held it only in frontmatter: `encode-lessons-in-structure`, `guard-the-context-window`, `laziness-protocol`.
- Strip `foundational-thinking` to scaffold-first and option value.
- `minimize-reader-load` uses seam and interface.
- `laziness-protocol` adds the shortcut marker: a deliberate shortcut gets a one-line comment that names its ceiling and the upgrade path.
- `never-block-on-the-human` holds the fact, experiment, or decision classifier.
- `seam-discipline` holds the locality caveat: extract a pure function only when the pure core keeps locality.
- Keep the citation contract: name each principle that shaped a decision and the choice it changed, and cite only a principle whose file you read this session. `pmatt-rules` holds it.

## Router

`skills/pmatt-mode/` holds `SKILL.md`, `playbooks/`, `references/models.md`, `references/review-bot-triage.md`, and `scripts/watch-pr/`.

- Playbooks kept (20): `investigation`, `bug-fix`, `perf-issue`, `hillclimb`, `runtime-forensics`, `trace-forensics`, `feature`, `refactoring`, `prototype`, `visual-parity`, `authoring-a-skill`, `eval`, `babysit`, `shipping`, `autonomous-run`, `autopilot-full`, `autopilot-stack`, `session-pickup`, `pause-safely`, `opening-a-pr`.
- Playbooks dropped: `orchestrate` (beta, needs Cursor Projects), `multi-phase-plan` (too heavy as a default), `worktree-cleanup` (macOS and Cursor paths). Drop `check-plan.mjs`, `check-plan.test.ts`, and `worktree-audit.sh` with them.
- A new route for planned, multi-session work: the router names `wayfinder`, `to-spec`, `to-tickets`, `implement`, or `implement-spec` and tells the user to run it. Those are user-invoked, so the router never calls them.
- `bugbot-triage.md` becomes `review-bot-triage.md`, for any review bot.
- `prototype.md` and `opening-a-pr.md` become thin playbooks that call the `prototype` and `pr` skills.
- With a `.feature-map/`, `opening-a-pr.md` runs the `feature-map` skill's Synchronize mode after the final rebase, without asking. `pmatt-rules` runs that step after any commit, even when no PR opens.
- After any commit that touches a file in a `formal-*` skill's coverage record, `pmatt-rules` runs that skill's check and updates the verification in its own commit.
- In a hub, the router's `SKILL.md` makes a worker's worktree as `docs/agents/workspace.md` says, in place of `isolation: "worktree"`.
- `authoring-a-skill.md` calls `writing-for-agents`, `skill-descriptions`, and `writing-files`, then runs `node scripts/check-skills.mjs` when the skill lives in this repo.
- `references/models.md` maps each role to `opus` or `sonnet` plus an effort. Panels vary constraint and tier, and say that they are one model family.
- Reply rules: keep pstack's evidence labels (measured, inferred, guess) and "never hand the human a check you could run". The shape of the final reply follows the user's `end-with-report` hook.

## Replacements across every skill

| Old | New |
|---|---|
| `setup-matt-pocock-skills`, `setup-pstack` | `setup-pmatt-stack` |
| `ask-matt`, `poteto-help` | `pmatt-help` |
| `poteto-mode`, `/pstack:<x>` | `pmatt-mode`, `/pmatt-stack:<x>` |
| `poteto-agent` | `pmatt-agent` (plugin agent `pmatt-stack:pmatt-agent`) |
| `principle-<x>` skill | the `principles` skill, file `<x>.md`, with the renames above |
| pstack `teach`, `reflect`, `bro` | `explain`, `retro`, `wait-what` |
| `unslop`, `technical-writing` | `writing-files` for files, PR bodies, and commit messages. For chat replies, the router's reply rules. |
| `deslop` before commit | `no-comments`, then a subtraction pass per `laziness-protocol` |
| `control-ui`, `control-cli` | the project's `verify-<app>` skill. When none exists, say so and offer `create-verification-skill`. Never claim a pass without one. |
| `Task`, `AskQuestion`, todolist | the Agent tool, `AskUserQuestion`, the session's task list |
| `/loop` | a background Bash run (it wakes the session when it exits) or the Monitor tool. The user's settings deny `ScheduleWakeup` and `CronCreate`. |
| cloud agent, `environment: "cloud"` | the Agent tool with `isolation: "worktree"`. The worktree branches from the default branch, so name the branch the worker checks out. |
| `readonly: true` | `subagent_type: "Explore"`, and the brief says "do not edit files" |
| model slugs, "a different model family" | `opus` or `sonnet` plus an effort, and "a different constraint and tier" |
| Bugbot | any review bot, per `review-bot-triage.md` |
| `~/.cursor/...`, Cursor transcripts | `~/.claude/...`, `~/.claude/projects/<slug>/*.jsonl` |
| `/tmp/...` | `.scratch/...` in the repo |
| a heredoc for file content | write the file with the Write tool, then `--body-file` or `git commit -F` |
| `../<other-skill>/SKILL.md` | the skill's name. Call a model-invoked skill with the Skill tool. For a user-invoked one, tell the user to run `/pmatt-stack:<name>`. |
| "boundary" for a module edge | seam or interface |

Frontmatter: `name` equals the folder name. Drop pstack's `icon` and `color`. Write each description by the rules in `skill-descriptions`. Run `node scripts/check-skills.mjs skills/<name>` on each finished skill.

## Agents

| Agent | Source | Changes |
|---|---|---|
| `agents/pmatt-agent.md` | P:../agents/poteto-agent.md | Rename. `model: inherit`. A delegate that `pmatt-mode` or any pmatt-stack skill may spawn. Its first step loads `pmatt-rules`. Drop the search of `~/.claude/plugins/` for pmatt-mode and its version tie-break. |
| `agents/pmatt-worker.md` | new | A top-level headless runner for callers such as a factory, not a delegate. Its first step loads `pmatt-rules`. It owns its run and every spawn, runs the slash command in its prompt, and follows the headless rule. |
| `agents/comment-sicko.md` | P:../agents/comment-sicko.md | Port. Keep shortcut-marker comments. |

## Left out

- Matt `in-progress/`: `chief-of-staff`, `claude-handoff`, `loop-me`, `setup-ts-deep-modules`, `software-factory`, `writing-beats`, `writing-fragments`, `writing-shape`. All are beta.
- Matt `misc/`: frozen.
- Matt `wizard`: switched off in the user's settings.
- Removed in 0.8.0 because no session on the user's machine ever invoked them: Matt `teach` and `to-questionnaire`; pstack `automate-me`, `correct`, `figure-it-out`, `ketchup`, `recall`, `sharpen`, `swarm`, and `teach` (which was ported as `explain`). `how` covers one-off explanations, and the Agent tool fans out parallel workers in one message.
- pstack `reframe` and `no-prose`, added upstream after the 2026-11-06 snapshot. `domain-modeling` already sharpens a project's words, and the `encode-lessons-in-structure` principle already turns enforceable prose into checks.
- pstack: `make-bot-ui`, `ketchup-video`, `bro`, `in-your-own-words` (now a `pmatt-rules` rule), `technical-writing` and `unslop` (replaced by `writing-files`), Benny automations, the three dropped playbooks.
