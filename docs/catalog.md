# Catalog: what the plugin ships and where each skill comes from

This file is the contract for the port. It fixes every skill name, its source, its invocation mode, and the changes it needs. [analysis.md](analysis.md) holds the reasons. Upstream snapshots live in `upstream/`, at the commits in [upstream/UPSTREAM.md](../upstream/UPSTREAM.md).

The tables use these keys:

- `M:` path under `upstream/mattpocock-skills/skills/`
- `P:` path under `upstream/pstack/skills/`
- `U:` the user's own skill under `~/.claude/skills/`
- `A:` path in [UditAkhourii/adhd](https://github.com/UditAkhourii/adhd) at commit `47beee2`, with no copy in `upstream/`
- `B:` path in [bostonaholic/skills](https://github.com/bostonaholic/skills) at commit `0d9d286`, with no copy in `upstream/`
- **user** means `disable-model-invocation: true`: only a person types it. **model** means the agent and other skills can reach it with the Skill tool.

Plugin name: `pmatt-stack`. A person types `/pmatt-stack:<skill>`.

## Scope rules

- Claude Code on Windows only. Scripts run in Git Bash. Drop every Cursor and Codex branch, and every `agents/openai.yaml`.
- Stable skills only. Matt's `in-progress/` and `misc/` buckets are out. pstack's `orchestrate` playbook is out.
- Models: `opus` or `sonnet`, with an effort. Never `haiku`.
- `writing-files` is the user's own skill, moved here from `~/.claude/skills/` so a headless run can load it. Keep no second copy there.
- `feature-map` lives in its own repo and is installed in each product repo at `.claude/skills/feature-map/`. Skills here call it by name and never copy it. `feature-map` owns the feature map: features, rules, outcomes, evidence, and actions. `verify-<app>` owns running the app.
- No skill here names another project, its tools, or its harness.
- The user's global `end-with-report` hook shapes every final reply. The router's reply rules defer to it.
- ponytail is uninstalled. The laziness voice is the `laziness-protocol` principle.

## Skills (57)

### Entry points

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `pmatt-mode` | user | P:poteto-mode, P:in-your-own-words, M:engineering/ask-matt | The router. See [Router](#router). Its first step loads `pmatt-rules`. |
| `pmatt-rules` | model | P:poteto-mode, P:in-your-own-words, the "No AI slop" section of `~/.claude/CLAUDE.md` | The rules every run shares, moved out of the router: how to reach another skill, the Non-negotiables, the triggers that apply outside a playbook, the citation contract, Autonomy, and the comments rule. Autonomy adds the headless rule: in a `pmatt-worker` run, or when the prompt says headless, each question, approval, or pause goes back to the caller in the form its prompt names, and the run stops. The `writing-files` row follows the user's global list and gives working files no pass. `check-skills` fails a skill on its list whose first step does not load `pmatt-rules`. It also fails a skill outside `pmatt-rules` that holds one of the `pmatt-rules` rule sentences. |
| `pmatt-help` | user | M:engineering/ask-matt, P:poteto-help | One help skill that names the next skill and never starts work. Matt's flow map plus pstack's close-calls table. It opens the SKILL.md of any skill it recommends before it describes it. It says that user-invoked skills are installed even though the agent cannot call them. It names `feature-map` for questions about what the product does. |
| `setup-pmatt-stack` | user | M:engineering/setup-matt-pocock-skills, P:setup-pstack | Keep the tracker, labels, and domain docs from Matt's setup. Drop pstack's model-rule writer (the router's `references/models.md` holds the roles). Keep the offer to run `create-verification-skill`. Replace every heredoc in the tracker templates with "write the body to a file, then `--body-file`". If the repo has no app that starts yet, skip the offer and say that `implement-spec` creates the `verify-<app>` skill once the app first starts. Exploration checks for the `feature-map` skill. The offer to run `create-verification-skill` needs that skill. Section D asks whether the repo is a hub. In a hub, it writes `docs/agents/workspace.md` from the skill's seed template and adds `.worktrees/` to the hub's `.gitignore`. It writes nothing into a code repo. Section E asks for a scope record and writes `docs/agents/scope.md` from the skill's seed template. |
### Planning and building (Matt's chain)

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `wayfinder` | user | M:engineering/wayfinder | Rename references. Name `idea-refine` as the diverge step. Before the first question on a ticket, introduce the ticket to a user who has no context: the destination, what the ticket decides, the decisions it builds on, and what it unblocks. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. In a headless run, a HITL ticket returns its first question and stops, and a missing tracker takes the local-markdown default. Research subagents keep the default type. When `idea-refine` ran, its Destination is the map's destination, and the breadth-first grill asks only what its parts miss. |
| `to-spec` | user | M:engineering/to-spec | Stop putting `ready-for-agent` on the parent spec. Only tickets get it. With a `.feature-map/`, record the spec's features, rules, and outcomes as `proposed`. Back the approved intent with a stakeholder confirmation. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. In a headless run, it stops at the feature list and writes no stakeholder confirmation. |
| `to-tickets` | user | M:engineering/to-tickets | Every acceptance criterion must be falsifiable: name the command, test, or observation that fails it. A criterion that only the running app can show names the user journey that fails it. Place the first drivable ticket as early as the blocking edges allow, keep it thin, give it a criterion that a `verify-<app>` skill exists and its proof run passes, and give each surface its own. Name the first drivable ticket below the ticket list. When a ticket depends on a component outside this repo, write its criteria against this repo's side of the seam. Put the claim that only the full system can prove on a Needs line, which never blocks the ticket. A missing seam gets a prefactor ticket. With a `.feature-map/`, a criterion that only the running app can show also names its outcome. In a hub, each ticket names one code repo on a `Repo:` line. A change across two code repos becomes one ticket per code repo, joined by a blocking edge. The code repos that the workspace doc lists are part of the project, not components outside it. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. In a headless run, the quiz returns the breakdown and its questions and stops. |
| `implement` | user | M:engineering/implement, P:poteto-mode/playbooks/feature.md, refactoring.md | Fix the order bug: commit first, then run `code-review` against the pre-ticket commit. After review, tick the ticket's acceptance boxes and close or relabel the ticket. Add pstack's throughput checkpoint, and "keep a refactor only if reader load dropped". Warn that worktrees lack gitignored fixtures, so a skipped test is not a pass. Drive each criterion that only the running app can show through the `verify-<app>` skill. If the ticket asks for that skill and the app starts, create the skill. An unverified criterion is unmet. Needs lines never block the ticket, and the report lists them as not checked here. For each criterion that only the running app can show, run the action for its outcome. When no action exists, write one. With a `.feature-map/`, run the `feature-map` skill's Synchronize mode last, without asking. In a hub, work in a worktree of the ticket's code repo, made as the workspace doc says. After review, run the check of each `formal-*` skill whose coverage record names a changed file, and update that skill's verification in its own commit. Before writing logic, read the `model-in-data` and `laziness-protocol` principles. In the commit message, name each principle that changed a choice. Load `pmatt-rules` first, and take the feature-map sync from it. An ambiguous ticket reference goes back to the caller in a headless run. Outside a hub, on the default branch of a repo with a remote, branch first. Shape the commits before Synchronize, and never rebase after it. Open the PR through `pr`, with `Closes #<n>` for a tracker issue, and name the babysit and shipping playbooks. A triage agent brief is the contract when the ticket has one. Before writing logic, read the `garden-within-the-diff` principle. After review, fix blocking findings, make the garden findings it takes in `Tidy:` commits, and file follow-ups as tickets. A change that replaces a test writes a strength table for `code-review`. A blocking finding that cites a written rule a script can decide gets a check, with every existing breach fixed in the same commit. |
| `implement-spec` | user | M:engineering/implement-spec, the former "Implementing a spec" section of `~/.claude/CLAUDE.md`, which now lives only in this skill, P:poteto-mode/playbooks/autopilot-full.md | Bake in every CLAUDE.md rule: explore first, at most three implementers, the implementer brief, a `code-review` per ticket with a fresh fixer, the merge policy, one full test run per merge. The ticket-ticking subagent runs on `sonnet`, not Haiku. Add a stop rule after the fix pass. Define the merger subagent inline. Add "assume the session dies": push early, record each subagent's id, state, and stuck-after time. Implementers skip each criterion that only the running app can show and list it for the parent. Create the `verify-<app>` skill after the first merge that makes the app start. Add a final step where a `sonnet` verifier extends the feature map, drives every feature and every such criterion, and saves evidence. A failure keeps the PR a draft. The verifier leaves Needs lines alone, and the final report lists them as not checked here. The verifier writes and accepts an action for each new feature, runs every action, and reports verdicts from the imported runs. With a `.feature-map/`, the verifier first runs the `feature-map` skill's Synchronize mode, even when the work has no surface a user drives. Add an "In a hub" section with one integration branch and one integration worktree per code repo, ticket worktrees that the parent makes in place of `isolation: "worktree"`, and one PR per code repo. In a hub, the verifier serves every code repo's tip through the hub's `verify-<app>` skill. Implementers run the check of each `formal-*` skill their ticket touches and update its verification. Before writing logic, implementers read the `model-in-data` and `laziness-protocol` principles. In their commit messages, implementers name each principle that changed a choice. Load `pmatt-rules` first. Implementers, fixers, mergers, and the `create-verification-skill` runner run as `pmatt-stack:pmatt-agent`. The explorer and the verifier load `pmatt-rules` before they write a file people read. Subagents that commit code leave Synchronize to the step 9 verifier. Each ask or pause step goes back to the caller in a headless run. Keep a run log at `.scratch/<spec-slug>/run-log.md`, changed only through `scripts/run-log.mjs`. Save each brief and report. Remove worktrees only through `scripts/cleanup-worktree.mjs`. The first ticket that sets up the check command also runs the suite from a fresh clone. The verifier reports `PASS`, `COVERED-BY-TESTS`, `NOT RUN`, or `FAIL`. The draft PR is the one exception to `pr`'s ready rule. The explorer, ticking, and verifier subagents run as `pmatt-stack:pmatt-agent`. The final report names the babysit and shipping playbooks. Implementers read `garden-within-the-diff`. The fixer runs only for blocking or garden findings, makes the garden findings it takes in `Tidy:` commits, and leaves follow-ups for the ticking subagent to file. Before the fan-out, build each shared piece that step 2 names in the ticket that step 2 chose for it. Before verifying, one consolidation subagent folds the shapes that tickets duplicated. An implementer that replaces or rewrites a test, observation, or check fills in a strength table. When the blocking findings of two tickets' reviews cite the same written rule, one subagent adds a check for that rule before the next fan-out, and fixes every existing breach in the same commit. |
| `implement-tickets-sequentially` | user | U:implement-tickets-sequentially | Copy with `ticket.md`. Rename references. `ticket.md` drives each criterion that only the running app can show through the `verify-<app>` skill. An unverified criterion blocks the ticket. `ticket.md` reports Needs lines under `Needs attention` as not checked here. `ticket.md` runs the action for each such criterion's outcome, and writes an action when none exists. With a `.feature-map/`, `ticket.md` runs the `feature-map` skill's Synchronize mode after it verifies those criteria. In a hub, `ticket.md` works in a worktree of the ticket's code repo. It runs the check of each `formal-*` skill the ticket touches and updates its verification. Before writing logic, `ticket.md` reads the `model-in-data` and `laziness-protocol` principles. In the commit message, `ticket.md` names each principle that changed a choice. Both files load `pmatt-rules` first. The per-ticket subagent runs as `pmatt-stack:pmatt-agent`. `ticket.md` takes the feature-map sync from `pmatt-rules`, and returns a question only the user can answer as its blocker. Each ticket runs `no-comments` before its commit. The parent branches off the default branch first and opens one PR at the end. In a hub, each `ticket.md` run opens its own PR. A triage agent brief is the ticket's checklist when it has one. `ticket.md` reads `garden-within-the-diff`, fixes blocking findings, makes the garden findings it takes in `Tidy:` commits, and files follow-ups as tickets. `ticket.md` writes a strength table when it replaces a test, and reports the rules its blocking findings cited. When a rule appears in a second report, the parent adds a check for it before the next ticket. |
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
| `architect` | model | P:architect, M:engineering/codebase-design | Rewrite in Matt's vocabulary (seam, interface, depth, deletion test) and call `codebase-design` for it. Keep the lifecycle (ground, sketch, agree, implement, scrap) and the usage-first rationale page. The user checkpoint applies only to one-way doors. Model-invoked. Load `pmatt-rules` first. |
| `improve-codebase-architecture` | user | M:engineering/improve-codebase-architecture | Add a "report only" mode that writes the survey and stops. Load `pmatt-rules` first. |
| `prototype` | model | M:engineering/prototype, P:poteto-mode/playbooks/prototype.md, P:principle-experience-first, P:principle-exhaust-the-design-space | Add: a prototype replaces a question to the human when an experiment can settle it. Variants sit behind one switcher. Propose a variant the user did not ask for. |
| `arena` | model | P:arena, M:engineering/codebase-design/DESIGN-IT-TWICE.md | Add Matt's one constraint per runner. Runners on `sonnet`, judge on `opus`. Say that every panel is one model family. Its first step loads `pmatt-rules`. Runners are `pmatt-stack:pmatt-agent`. The judge stays `Explore`. |
| `swarm` | model | P:swarm | Port. Its first step loads `pmatt-rules`. A worker that edits files is `pmatt-stack:pmatt-agent`. A worker that only reads stays `general-purpose`. |
| `sharpen` | user | P:sharpen | Port. |
| `to-questionnaire` | user | M:productivity/to-questionnaire | Rename references. |

### Understanding

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `how` | model | P:how | Add: when the user asks to keep the findings, write them to a file as `research` does. With a `.feature-map/`, start from `fmap find`. Send product questions to the `feature-map` skill's Investigate mode. Load `pmatt-rules` first. Model-invoked. |
| `why` | model | P:why | Finish the cut-off "Common Failure Modes" list. Fix the missing step 2 in `references/sources/slack.md`. Load `pmatt-rules` first. Model-invoked. |
| `research` | model | M:engineering/research, P:why | Add `why`'s confidence tiers. Add one line: a research subagent never spawns another research subagent. Load `pmatt-rules` first. The background agent keeps the default type and loads `pmatt-rules`, so it applies the rules. |
| `explain` | model | P:teach | Renamed from pstack's `teach`. One-shot explainer. Model-invoked. |
| `teach` | user | M:productivity/teach | Fix the orphaned `GLOSSARY-FORMAT.md` link. Randomise which option holds a quiz's right answer. Write `GLOSSARY.md` in the `domain-modeling` format. |
| `wait-what` | user | M:productivity/wait-what | Rename references. Replaces pstack's `bro`. |
| `ketchup` | model | P:ketchup | Port. `ketchup-video` is out. Model-invoked. |
| `handoff` | user | M:productivity/handoff | Write the handoff to `.scratch/handoff.md` in the repo, not the OS temp folder. Name `recall` as the reader. |
| `recall` | user | P:recall | Read transcripts from `~/.claude/projects/<slug>/*.jsonl`, this workspace only. |

### Code, tests, and debugging

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `tdd` | model | M:engineering/tdd, P:tdd, P:principle-test-behavior-not-implementation | One merged skill on Matt's base. Add the rule that the test must fail for the intended reason. Add a fallback for when a test is impractical, the rule "prefer no new test over a bad test", and the evidence report. A database write counts as behaviour when the observer sits outside the code under test. Add the "Exact assertions" rule, the "Duplicate" and "Testing the double" anti-patterns, and the "Red again after green" check. After green, tidy only within the `garden-within-the-diff` limits, in `Tidy:` commits, and never change the failing-first test commit. |
| `diagnosing-bugs` | model | M:engineering/diagnosing-bugs, P:poteto-mode/playbooks/bug-fix.md, P:principle-fix-root-causes, P:principle-attack-the-premise | Matt's six phases. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. Reproduce through `verify-<app>` per the `pmatt-rules` row. Before the fix, read `fix-root-causes` (the guard-legitimacy test, "pattern, not instance") and `attack-the-premise` (the breaker after two failed fixes) in full, and write the failing regression test through `tdd`, or report the missing seam. Point the perf branch at `pmatt-mode`'s perf playbooks. The agent cannot run the HITL script, so the user runs it and the script writes `hitl-result.txt` for the agent to read. |
| `typescript-best-practices` | model | P:typescript-best-practices | Port. |
| `no-comments` | model | P:no-comments | Keep a comment that records a deliberate shortcut and its ceiling. Treat existing `ponytail:` comments as such. Keep a comment that the diff moves together with the code it describes, when both stay the same except for whitespace, the comment is still true, and the comment is not a lint or type suppression. When Comment Sicko refutes such a comment, leave the comment in place and report what Comment Sicko said. A headless run does not stop for an encoding offer. |
| `benchmark-checklist` | model | P:benchmark-checklist | Port. |
| `show-me-your-work` | model | P:show-me-your-work | Port. `log.sh` runs in Git Bash and records each row's author in a `by` column. `calls.js` lists each tool call in a transcript with its time. A row logged late passes that time to `log.sh --at`, and the transcript audit walks the list. |
| `figure-it-out` | model | P:figure-it-out | Port. Route "needs decisions across sessions" to `wayfinder` and "needs one gated run" here. |
| `correct` | user | P:correct | Port. |

### Review, verify, ship

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `code-review` | model | M:engineering/code-review | Add one line: a review subagent never spawns another review subagent. Keep the name. Claude Code also has a built-in `/code-review`, so a person types `/pmatt-stack:code-review`. In a hub, run git with `-C <worktree>` and read standards from both the hub and the code repo. Load `pmatt-rules` first, and point each ask at the `pmatt-rules` headless rule. The reviewers keep the default type, and load `pmatt-rules` only when they write a file that people read. Label each finding blocking, garden, or follow-up by the `garden-within-the-diff` limits. A smell from the smell baseline is never blocking. Read `docs/agents/scope.md` and drop findings about cases it rules out. Duplicated Code needs three copies. The Spec axis checks the implementer's strength table. |
| `interrogate` | model | P:interrogate | Port. The panel is one family, so vary constraint and tier and say so. Adversaries run as `pmatt-stack:pmatt-agent`, because they write repro code. Load `pmatt-rules` first. |
| `blast-radius` | model | P:blast-radius | Port. |
| `pr` | model | M:engineering/pr, P:poteto-mode/playbooks/opening-a-pr.md | One template: Why, Summary visual, What changed, Evidence, Merge danger (door and blast radius), Verification. Add pstack's commit and stack mechanics. Load `pmatt-rules` first, which runs `writing-files` on PR prose and opens Why with the goal restatement. Write the body to a file and pass `--body-file`. In a hub, open the PR with the command the workspace doc names, and link the PRs that the same change opens in other code repos. A build skill such as `implement-spec` may open a draft. A bug fix's failing test is a commit below the fix, in the same PR. Never rebase below a feature-map Synchronize commit. |
| `create-verification-skill` | model | P:create-verification-skill | The generated `verify-<app>` skill replaces `control-ui` and `control-cli`. For a web UI it may drive the built-in browser (`mcp__Claude_Browser__*`). For a feature that depends on a component outside this repo, the `verify-<app>` skill drives the feature with a fake at the seam. Its `Gotchas` section says what the fake cannot prove. The generated skill ships a harness that meets the `feature-map` contract and exports `launch()`, `doctor()`, and `stop()`. `create-verification-skill` adds a `CLAUDE.md` line that names the generated skill. The `feature-map` skill seeds the map and holds the actions. The Markdown feature files and their example are gone. A leased environment is a pool slot that the harness claims, resets, deploys to, and releases. For a leased environment, `launch()`, `doctor()`, and `stop()` keep their names and wrap the lease tool. In a hub, the `verify-<app>` skill lives in the hub, `launch({ commits })` deploys one commit per code repo, and `version(repo)` returns one code repo's commit. It migrates an older verify skill to the harness contract, and generates a CommonJS harness when the app's package is CommonJS. Load `pmatt-rules` first. |
| `maintain-verification-skill` | model | P:maintain-verification-skill | Port. Runs the `feature-map` skill's Synchronize mode first, then runs and imports every action. Its edit scope adds `.feature-map/`. In a hub, run the pass once per map, with `--source` set to a worktree of that map's code repo. Load `pmatt-rules` first. |
| `create-formal-verification-skill` | user | P:create-formal-verification-skill | Port. Name the toolchain: Node 22.18+, Java, TLC, and Git Bash or PowerShell. The coverage record lists repo-relative paths, because the build skills match it against `git diff --name-only`. In a hub, the generated `formal-*` skill lives in the hub and puts the code repo's name before each path. Name `implement-tickets-sequentially` among the build skills that run the check. |
| `maintain-formal-verification-skill` | user | P:maintain-formal-verification-skill | Port. |
| `statechart` | model | P:statechart | Port the scripts with Windows support: `taskkill /T` in place of POSIX process groups, CRLF-safe line reading, and a TypeScript `JAVA` wrapper run through Node. Keep the test corpus. |

### Learning and improving

| Skill | Mode | Sources | Changes |
|---|---|---|---|
| `retro` | user | M:engineering/retro, P:reflect | Matt's categories become the reviewer lenses. Add reflect's three reviewers, the synthesizer filter, and the approval gate. Load `pmatt-rules` first. |
| `writing-for-agents` | model | M:productivity/writing-for-agents | Rename references. |
| `writing-files` | model | U:writing-files | Copy with `patterns.md`, unchanged. It is the house standard for any file people read. `pmatt-rules` and the router call it. |
| `skill-descriptions` | model | U:skill-descriptions | Copy. Step 4 names this repo as the source copy. |
| `automate-me` | user | P:automate-me | The generated `<name>-mode` skill goes in `.claude/skills/` or in this plugin. Load `pmatt-rules` first. Model the generated skill on `pmatt-rules` and the router together. |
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
- pstack: `make-bot-ui`, `ketchup-video`, `bro`, `in-your-own-words` (now a `pmatt-rules` rule), `technical-writing` and `unslop` (replaced by `writing-files`), Benny automations, the three dropped playbooks.
