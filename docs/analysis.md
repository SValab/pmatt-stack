# Matt Pocock skills + pstack: analysis for a combined set

Sources, cloned into `.scratch/src/`:

- **Matt Pocock, `mattpocock/skills`** at `4ae2317` (2026-10-31), plugin `mattpocock-skills` v1.3.2, MIT.
- **Lauren Tan (poteto), `cursor/plugins/pstack`** at `6b03002` (2026-11-06), plugin `pstack` v0.15.36, MIT.

Notes on each source set, with every workflow step, artifact, and weakness, are in [notes/](notes/), files `A` to `F`. This file is the synthesis.

> **Status.** This is the plan written before the port, kept for its reasons. The build differs from it in many places. The build has 56 skills and 3 agents, uses only `opus` and `sonnet`, and moved the shared rules into `pmatt-rules`. The build also adds `pmatt-worker` for headless runs, the `feature-map` integration, hubs, and the headless eval. The plan's open questions are settled. Where this file and the skills differ, [catalog.md](catalog.md) and the skills are current.

---

## 1. TL;DR

- The two sets fit together well. They overlap on only about a dozen jobs. Matt's set is strongest **before the code** (alignment, domain language, specs, tickets, design vocabulary). pstack is strongest **during and after the code** (verification, evidence, adversarial review, measurement, PR landing, long unattended runs).
- They disagree on four things that a merge must settle: planning (Matt plans in the tracker, poteto says "the best spec is code"), autonomy (Matt waits for the user's decisions, pstack proceeds and reports), the entry point (Matt's small composable skills against pstack's one router with 23 playbooks), and model diversity (pstack assumes Grok plus Claude; Claude Code only has Claude).
- Your setup already leans to a merge. Your CLAUDE.md overrides Matt's `grilling` with a Decide/Ask split, which is pstack's never-block-on-the-human principle in Matt's skill. Your `implement-spec` rules (review per ticket, cap of three implementers, merge policy) fix gaps the notes found in Matt's skill. Ponytail duplicates pstack's laziness-protocol.
- pstack is Cursor-first. It ports to Claude Code through a mapping table (`docs/harness/claude-code.md`) and a generated copy, but it loses its cross-model panels, `/loop`, cloud agents, Bugbot, and the `cursor-team-kit` skills (`deslop`, `control-ui`, `control-cli`). About ten playbooks need a control skill that does not ship.
- Recommended shape: about 50 skills in one Claude Code plugin (about 45 without the optional extras). Use Matt's invocation model and vocabulary as the base, pstack's router and playbooks as the main entry point, and fold pstack's 24 principle skills into one `principles` skill with about 17 reference files.

---

## 2. The two sets at a glance

| | Matt Pocock | pstack |
|---|---|---|
| Size | 39 skills: 27 promoted (`engineering/` 20, `productivity/` 7), 8 beta (`in-progress/`), 4 frozen (`misc/`). About 46k words. | 58 skills: 34 task skills and 24 principles. Plus 23 playbooks inside `poteto-mode`, 2 subagent definitions, and the Benny automation pack. About 96k words. |
| Thesis | "Real engineering, not vibe coding". Fix misalignment, verbosity, broken code, and the ball of mud. | "if you want to go fast, go deep first". Less code, higher quality, and parallel agents you can trust. |
| Entry point | You type the skill for the phase (`/grill-with-docs`, `/to-spec`, ...). `ask-matt` is an advisory router that names the next skill and stops. | You type `/poteto-mode <task>`. It matches one of 23 playbooks, copies its steps into the todo list, and runs other skills as the steps need them. |
| Invocation | Split by design. 16 user-invoked orchestrators (`disable-model-invocation: true`). 11 model-invoked primitives that the agent or other skills can reach. "A user-invoked skill may invoke model-invoked skills, but never another user-invoked one." | Every skill is user-invoked, including all 24 principles. Skills reach each other by reading files by path. In Claude Code the Skill tool refuses them, so the adapter says to `Read` the SKILL.md instead. |
| Human role | Decides. Grilling asks every decision and waits. tdd confirms seams with the user. | Course-corrects after the fact. Proceed, then present. Pause only for irreversible actions. An empirical question goes to a prototype, not to the human. |
| Planning | Core of the set: `wayfinder` (multi-session decision map), `to-spec`, `to-tickets` (vertical slices with blocking edges), `implement-spec` (task graph). | "i don't believe in planning." One heavy, optional plan format (multi-phase plan, lint-checked, 10 live verification lanes per PR). |
| Verification | tdd, diagnosing-bugs (feedback loop first), two-axis code-review. | A whole layer: prove-it-works, interrogate (only run-proven findings), blast-radius, benchmark-checklist, generated verify skills, formal verification (TLA+), independent verifiers before merge. |
| Models | Any one model. Never names a vendor. | Per-role model routing. Code goes to `grok-4.7`, judgment and prose to `claude-opus-5-5`. Reviewers and judges come from a different model family. |
| Harness | Harness-neutral text, mostly Claude Code phrasing ("Call the Skill tool with X"). Codex metadata in `agents/openai.yaml`. | Cursor-first: `Task`, `AskQuestion`, `/loop`, Custom Modes, cloud agents, Projects, Bugbot, Automations, `cursor-team-kit`. Claude Code gets a generated copy and an adapter table. |
| State on disk | `GLOSSARY.md`, `docs/adr/`, `docs/agents/*.md` (tracker config), `.scratch/<feature>/`, `.out-of-scope/`, tracker issues. | `decision.tsv` audit logs, rationale pages, generated `verify-*` skills and feature maps, the `pstack-models` rule, PRs. |
| Packaging | `.claude-plugin/plugin.json` with an explicit `skills` array. Installs on Claude Code, Codex, Copilot, VS Code, Gemini, and skills.sh. Changesets with one repo version. | `.cursor-plugin/plugin.json`. Claude Code installs `harness/pstack/claude-code/`, built by `scripts/generate-pstack-harness-trees.mjs`, which fails CI on drift. |
| Governance | Curated and closed to new skills. Issues need an observed failure. `.out-of-scope/` records each rejected idea. `misc/` is frozen. | "fork it. improve it. make it yours. PRs are welcome!" `/automate-me` writes your own `<name>-mode`. |

---

## 3. Philosophy: where they agree and where they split

### Shared ground (keep as is)

1. **Feedback first.** Matt's diagnosing-bugs refuses any theory before a "tight, red-capable" loop exists. pstack's prove-it-works and bug-fix playbook demand runtime evidence. "'It compiles' is not evidence."
2. **Subtract and stay small.** Matt has YAGNI scoping, the Speculative Generality smell, and no-op pruning. pstack has laziness-protocol and subtract-before-you-add. Ponytail is the same idea.
3. **Encode lessons as checks, not prose.** Matt's retro says "Default to building the check over writing the rule." pstack's correct and encode-lessons-in-structure rank the fix: architecture, then types, then lint, then tests, docs last.
4. **Test behaviour through a public surface.** Matt's tdd and pstack's test-behavior-not-implementation agree on almost every point.
5. **Fresh subagents talking through pointers.** Matt's implement-spec uses "context pointers". pstack sends fresh agents a consolidated brief and file paths.
6. **Words are infrastructure.** Matt has leading words, `_Avoid_` lists, and GLOSSARY.md. pstack steers by principle name ("apply prove it works") and cites stable unslop rule numbers.

### Real splits (the merge must pick)

| Topic | Matt | pstack | Recommendation |
|---|---|---|---|
| Human gates | Decisions belong to the user. Grilling waits. tdd confirms seams. improve-codebase-architecture ends on a question. | Proceed, then present. Confirm only irreversible actions. | Use the **fact / experiment / decision** classifier from poteto-mode, which matches your CLAUDE.md grilling rule. Facts: the agent finds them. Things an experiment can settle: prototype. Preferences, product calls, and one-way doors: ask the user. Seams: propose them and proceed, unless the user is present and objects. |
| Planning | Spec and tickets are the main path for multi-session work. | Code is the spec. Prototypes are "planning with code". | Keep Matt's planning chain for work that spans sessions. Take pstack's rule that an empirical "which approach" fork goes to a prototype before a grilling question. Drop pstack's ten-lane plan checker as the default. |
| Entry point | Many small skills, and you choose the phase. | One router that chooses for you. | Both. A router for "do this task well", plus Matt's phase skills reachable directly and from playbooks. See section 7. |
| Model diversity | One model. | A cross-family judge is a core belief. | In Claude Code, get diversity from **constraints**, not vendors. Use Matt's design-it-twice trick (each runner gets a different constraint) and mix tiers (Opus judge, Sonnet runners). Keep a hook for a second vendor through MCP if you have one. |
| "boundary" | Banned. Use seam and interface, because "boundary" collides with DDD. | Used everywhere (boundary-discipline). | Take Matt's vocabulary. Rewrite boundary-discipline and minimize-reader-load with "seam" and "interface". |
| Pure-function extraction | "pure functions extracted just for testability" is friction (no locality). | "Can this be a pure function? If yes, extract it." | Extract only when the pure core keeps locality. State that caveat in the principle. |
| Testing a DB write | Reading the DB directly is implementation-coupled. | "A row written" is behaviour. | Use pstack's tie-break: the effect counts as behaviour when the observer sits outside the code under test. Say so explicitly in the merged tdd. |
| Duplicate code | Duplicated Code smell, extract the shared shape. | "Three similar statements still beat a premature abstraction." | Both are judgement calls. Keep pstack's line in the principle and mark Matt's smell "possible". |
| Banned-pattern lists | Negation primes the behaviour. Prompt the positive. | unslop is about 30 "don't" rules. | Use unslop as a **review-time catalog** only. Phrase any guidance loaded while writing in the positive. Exempt defined leading words from unslop rules 26 and 32. |

---

## 4. Capability map

Verdicts: **A** = take Matt's, **B** = take pstack's, **A+B** = merge into one skill, **both** = keep two skills (renamed if needed), **drop** = leave out or park.

### Understand and orient

| Job | Matt | pstack | Verdict | Notes |
|---|---|---|---|---|
| Which skill fits? | ask-matt | poteto-help | A+B | One help skill that never starts the work. Use pstack's close-calls table and Matt's flow map. Both admit their maps drift, so generate the skill list from the manifest. |
| How does this code work? | (none) | how | B | Add Matt's research rule: write findings to a file when asked to keep them. |
| Why was it built this way? | (none) | why | B | The best epistemics in either set: five confidence tiers, the sycophancy trap, one investigator per evidence source. Fix the cut-off "Common Failure Modes" list. |
| External facts and docs | research | (none) | A | Add why's confidence tiers. The notes found an unbounded nesting bug (#530); Matt rejects guards in skills on principle, but a merged set can add one line. |
| Explain a change to me | (none) | teach | B, renamed `explain` | One-shot explainer, no quizzes, diagrams built up one part at a time. |
| Teach me a topic over weeks | teach | (none) | A | Multi-session course workspace. Fix the orphaned GLOSSARY-FORMAT.md and the quiz answer that is always option A. |
| Re-pitch the last message | wait-what | bro | A | Matt's names a register (STE100) and the glossary. Drop bro. |
| Catch me up | (none) | ketchup | B | Decision-ready action items. Drop ketchup-video (no toolchain named, niche). |
| Rebuild my context | handoff (push, before) | recall (pull, after) | both | They work in opposite directions. Pair them with pstack's pause-safely and session-pickup playbooks. Give handoff a fixed filename in the repo, not the OS temp dir. |

### Decide and design

| Job | Matt | pstack | Verdict | Notes |
|---|---|---|---|---|
| Interview me about a plan | grilling, grill-me, grill-with-docs | (none) | A | Bake your Decide/Ask split into the primitive. Add pstack's classifier (empirical question goes to prototype). |
| Widen a raw idea | (none) | (none) | yours | Your `idea-refine` already fills this. |
| Deepen my prompt | (none) | sharpen | B | Cheap. Run before grilling. |
| Restate my goal | (none) | in-your-own-words | fold | Becomes a rule in the router: every task opens with goal, problem, and smallest change. |
| Domain language | domain-modeling | (none) | A | Fix glossary bloat (the most-reported failure). |
| Data structure first | (none) | principle model-the-domain | B, renamed | Name collision with domain-modeling. Rename to `model-in-data` or similar. |
| Interface design | codebase-design (+ DESIGN-IT-TWICE) | architect | A+B | pstack's lifecycle (ground, sketch, agree, implement, scrap) and usage-first rationale page. Matt's vocabulary, deletion test, and one constraint per runner. Make the user checkpoint the default for one-way doors only. |
| Architecture survey | improve-codebase-architecture | (none) | A | Add a "report only" mode. Weaker models skip the report and grill for hours. |
| Prototype | prototype | Prototype playbook | A | Same idea. Matt's skill is more concrete (logic page versus UI variants on a real page). Add pstack's rule that a prototype replaces a question to the human. |
| Best of N | DESIGN-IT-TWICE (interfaces only) | arena | B | Hidden rubric, a judge, graft rather than average. Add Matt's constraint per runner. |
| Parallel fan-out | (none) | swarm | B | Declare the selection rule before spawning. "A gap does not count as a pass." |
| Ask someone else | to-questionnaire | (none) | A | |

### Plan

| Job | Matt | pstack | Verdict | Notes |
|---|---|---|---|---|
| Huge, foggy effort | wayfinder | figure-it-out | both | wayfinder persists decisions across sessions. figure-it-out designs a gated, auditable run inside one session. Route by "does this need decisions or a run?". |
| Spec | to-spec | (none) | A | Stop labelling the parent spec `ready-for-agent`. |
| Tickets | to-tickets | (none) | A | Require acceptance criteria you can falsify. |
| Multi-PR plan | (none) | multi-phase-plan playbook | drop or demote | Ten live lanes and a video for every PR is too heavy as a default. If you keep it, make the lane count a parameter and fix the hard-coded `origin/main`, `/loop 1h`, and checker path. |
| Long-running coordinator | chief-of-staff (beta) | orchestrate playbook | watch | Both are young. Orchestrate needs Cursor Projects and cloud agents. Revisit when Matt promotes chief-of-staff. |

### Build

| Job | Matt | pstack | Verdict | Notes |
|---|---|---|---|---|
| Build one ticket | implement | Feature / Refactoring playbooks | A+B | Fix Matt's order bug: implement runs code-review before it commits, but code-review diffs only committed work. Take pstack's throughput checkpoint and its "keep a refactor only if reader load dropped" rule. |
| Build a whole spec | implement-spec | autopilot-full / autopilot-stack | A, plus your CLAUDE.md rules | Your rules already add per-ticket review, a cap of three, and a merge policy. Add pstack's "assume the VM dies" and "stuck-after runtime" tracking. |
| Test-first | tdd | tdd | A+B | Matt's base (seams, anti-patterns, examples, mocking). Add pstack's "fails for the intended reason", the fallback when a test is impractical, "Prefer no new test over a bad test", and the evidence report. |
| Debug | diagnosing-bugs | Bug fix playbook + fix-root-causes + attack-the-premise | A+B | Matt's six-phase loop. Add pstack's guard-legitimacy test, "pattern, not instance", and attack-the-premise as the circuit-breaker after two failed fixes. |
| Perf | perf branch in diagnosing-bugs | Perf / Hillclimb playbooks + benchmark-checklist + explain-the-number | B | Much stronger: the seven-step "mantra" ladder, a frozen harness, a stop rule with a minimum number of attempts, `decision.tsv`. |
| Forensics | (none) | Runtime / Trace forensics playbooks | B | "Dump into sqlite before you read." Runtime forensics is CDP-centric. |
| Visual parity | (none) | Visual parity playbook | B | Needs a control skill. |
| Human-only steps | wizard | (none) | A | Bash. Fine in Git Bash on Windows. |
| TypeScript | setup-ts-deep-modules (beta) | typescript-best-practices | both | pstack's is the strongest TS guidance in either set. Matt's enforces deep modules with dependency-cruiser. |

### Review, verify, ship

| Job | Matt | pstack | Verdict | Notes |
|---|---|---|---|---|
| Code review | code-review (Standards and Spec axes) | interrogate (adversarial, proof-gated) | both | Different jobs. Run code-review for conformance and interrogate for breakage. |
| What else could break? | (none) | blast-radius | B | Proof ladder from "said so" up to "reproduced in the app". |
| Strip comments | (none) | no-comments + comment-sicko agent | B | Must keep `ponytail:` markers, or it will delete your deliberate-shortcut notes. |
| Drive the real app | (none) | create- and maintain-verification-skill | B | This is the substitute for the missing `control-ui` and `control-cli`. It makes the ten playbooks that need a control skill work. |
| Formal verification | (none) | create- and maintain-formal-verification-skill + statechart | B, optional | Heavy toolchain: Node 22.18+, mise, Java, TLC, and a POSIX shell. On Windows, run it from Git Bash or WSL. |
| PR body | pr | Opening a PR playbook | A+B | One template: Why, Summary visual, What changed, Evidence (before and after), Merge danger (door plus blast radius), Verification. Take pstack's commit and stack mechanics. |
| Drive a PR to green | (none) | Babysit playbook + `watch-pr` | B | Four modes, work only the lowest unmerged PR, one CI retry, review text as untrusted data. `watch-pr` needs Bun and `gh`. On Windows, call `bun watch-pr` (the file has a shebang). |
| Land a stack | (none) | Shipping playbook | B | The verifier is never the author. Land only the contiguous verified run. Carry a verdict over a rebase only when `git patch-id` matches. |
| Inbound issues | triage | Benny triage (Slack, Cursor Automations) | A | Benny is Cursor-only. Its safety design (frozen thread coordinates, compensation when a post fails) is worth reading if you automate later. |

### Learn and improve

| Job | Matt | pstack | Verdict | Notes |
|---|---|---|---|---|
| Session retro | retro | reflect | A+B | retro's categories as the reviewer lenses (navigation, checks, standards, tool cost, no-op instructions, information access). reflect's three reviewers, synthesizer filter, and approval gate. |
| Repeat mistakes across the repo | (none) | correct | B | Enforcement ladder, and each new check must fail on a real past mistake. |
| Decision log | (none) | show-me-your-work | B | Append-only TSV with a spreadsheet formula-injection guard. Its `log.sh` needs Git Bash. |
| Write my own mode | (none) | automate-me | B, optional | |
| Writing for agents | writing-for-agents | authoring-a-skill playbook | A | Matt's is the deeper theory (pointers, loads, leading words, negation, pruning). |
| Human-facing prose | (none) | technical-writing + unslop | B | But see your `writing-files` (section 6). |

### Leave out

- **pstack:** `make-bot-ui` (Cursor routines, plain HTTP on `0.0.0.0`, `curl | sudo sh`), `ketchup-video`, Benny (Cursor Automations), the macOS simulator part of worktree cleanup, and the Bugbot detection in `watch-pr` (harmless, but dead weight).
- **Matt:** all of `misc/` (frozen, known bugs; `git-guardrails` can be bypassed with `git -C`), the writing trio (personal article tooling), `loop-me` (personal automation), `software-factory` (beta glossary for remote agent fleets). `claude-handoff` is Claude Code only, which suits you; keep it as an optional extra.

---

## 5. Name collisions

Flat installs key on the folder name, so these must be unique.

| Name | Matt | pstack | Resolution |
|---|---|---|---|
| `tdd` | general red-green reference | bug-fix regression TDD | Merge into one `tdd`. |
| `teach` | multi-session course | one-shot explainer | Keep `teach` (Matt). Rename pstack's to `explain`. |
| `domain-modeling` / `model-the-domain` | glossary and ADRs | data structures and state machines | Keep `domain-modeling` (Matt). Rename the principle to `model-in-data`. |
| `prototype` | skill | playbook | One skill, which the playbook calls. |
| `code-review` | Matt | Claude Code built-in `/code-review` | Keep it. The plugin namespace (`/<plugin>:code-review`) reaches it. Matt's `.out-of-scope/` refuses renames for harness collisions. |

Your global CLAUDE.md names `grilling`, `implement-spec`, `code-review`, `tdd`, and `writing-files` directly. Keep those names, or your rules stop matching.

---

## 6. Fit with your own setup

| Yours | Overlaps | Recommendation |
|---|---|---|
| CLAUDE.md "Grilling" (Decide/Ask) | Matt grilling, pstack never-block-on-the-human | Move it into the merged grilling skill as the default. Then delete the override. |
| CLAUDE.md "Implementing a spec" | Matt implement-spec gaps (no per-ticket review, no cap, undefined merger) | Move it into the merged implement-spec. |
| `writing-files` | Matt writing-for-agents (agent docs), pstack technical-writing and unslop (human docs) | Decide which is the house standard. writing-files already covers both readers. Merge the other two into it, or have it call them. |
| `no-ai-slop`, `no-ai-slop-convo` | pstack unslop | Same job. Keep one catalog. |
| `skill-descriptions` | Matt SKILL-MECHANICS, pstack authoring-a-skill | Keep. It already invokes writing-for-agents. |
| `idea-refine` | none | Keep. It is the diverge step that neither set has. |
| `implement-tickets-sequentially` | Matt implement (one ticket per run, clear between) | Check whether it still earns a place next to implement-spec. |
| ponytail | pstack laziness-protocol and subtract-before-you-add | Pick one voice. If ponytail stays always-on, fold those two principles into a pointer to it. |
| end-with-report | pstack's "Writing the reply" rules, ketchup | Compatible. The router's reply rules should defer to it. |

---

## 7. Proposed architecture

### Layers

```
help / setup                     one-time and "which skill?"
router (mode) + playbooks        "do this task well": the main entry point
flow skills (user-invoked)       wayfinder, to-spec, to-tickets, implement, implement-spec, triage, retro ...
primitives (model-invoked)       grilling, domain-modeling, codebase-design, tdd, diagnosing-bugs, prototype,
                                 how, why, research, arena, swarm, interrogate, blast-radius, pr ...
principles (one skill)           index in SKILL.md, one reference file per principle
craft                            writing (yours), typescript, no-comments
verification kit                 create/maintain-verification-skill, formal verification (optional)
```

### Invocation rule

Use Matt's rule from `SKILL-MECHANICS.md`. A skill is model-invoked only when the agent or another skill must reach it. This fixes pstack's main problem under Claude Code: every pstack skill is user-invoked, so the Skill tool refuses it and the adapter falls back to reading files by path. Under this rule:

- The router, playbooks, and flow skills are **user-invoked**. They cost no context until you type them.
- Primitives the router calls are **model-invoked**. Each costs one description line, and the router reaches them with the Skill tool.
- Principles become **one** model-invoked skill (`principles`). Its SKILL.md is the inline index that poteto-mode already holds. The leaf files sit beside it. You still steer by name ("apply prove-it-works"), and you pay for one description, not 24.

### Principles: 24 down to about 17

- Merge `laziness-protocol` and `subtract-before-you-add`. Remove the third copy from `foundational-thinking`.
- Fold `migrate-callers-then-delete-legacy-apis` into `outcome-oriented-execution`.
- Strip `foundational-thinking` down to scaffold-first and option value.
- Fold `exhaust-the-design-space` into the prototype and design-it-twice text.
- Restore the core rule in the five bodies that hold it only in frontmatter (encode-lessons, exhaust-the-design-space, guard-the-context-window, laziness-protocol, migrate-callers).
- Wire the three orphans (attack-the-premise, experience-first, test-behavior-not-implementation) into diagnosing-bugs, prototype, and tdd.
- Keep the citation contract: "name each principle that shaped a decision and the choice it changed". Neither set has anything stronger for proving a rule was applied.

### Router changes for Claude Code

- Replace `/loop` with `Monitor` or a background Bash run that wakes the session when it exits. The adapter has no mapping for it today.
- Replace cloud agents with `isolation: "worktree"`.
- Remove model slugs. Use roles mapped to `opus`, `sonnet`, or `haiku` plus effort, read from one rule file. Replace "a different model family" with "a different constraint and a different tier".
- Replace `deslop` with your writing pass. Replace `control-ui` and `control-cli` with the project's generated `verify-<app>` skill, and have the playbooks fail closed when none exists ("run create-verification-skill first").
- Make every playbook's last step `pr` plus the Opening-a-PR mechanics.
- Keep: steps copied verbatim into the task list (a skipped step shows `skip: <reason>`), the goal restated first, fresh subagents with a consolidated brief, and "never hand the human a check you could run".

### Merge mechanics

1. **Port by rewriting, not by adapter.** pstack's generator injects one "read the adapter" line into 23 SKILL.md files and leaves the Cursor names in place. A fork for yourself should rewrite the names once. That is cheaper at run time and removes a source of drift.
2. **One plugin.** `.claude-plugin/plugin.json` with an explicit `skills` array, as Matt does. Use real directories, not symlinks (Codex drops symlinks). Add `agents/openai.yaml` only if you want Codex.
3. **One setup skill.** Merge `setup-matt-pocock-skills` (tracker, labels, domain docs) and `setup-pstack` (model roles, offer of a verify skill). Fix the heredoc advice in Matt's tracker templates, because your hook blocks heredocs. Use `--body-file`.
4. **Credits.** Both are MIT. Keep both copyright lines and add a CREDITS.md per skill, as Matt does for `pr`.
5. **Upstream tracking.** Both repos move fast (pstack at 0.15.x, Matt with three changesets pending). Record the source commit per skill so you can diff upstream changes later.

---

## 8. Defects found, to fix during the merge

### Matt

- implement runs code-review before committing, but code-review only diffs `<fixed-point>...HEAD`, so it reviews nothing.
- Nothing closes tickets or ticks acceptance criteria after implement, so the frontier never visibly moves.
- `ready-for-agent` on the parent spec makes AFK pollers try to build the whole spec.
- implement-spec has no stop rule after the review-fix pass (one report: about 4 hours on 5 tickets). Its "merger subagent" is undefined, since `resolving-merge-conflicts` was archived. It has no concurrency cap.
- Worktrees lack gitignored fixtures, so tests skip silently and report green.
- code-review and research can recurse without bound (more than 50 agents and about 450k tokens in reports).
- ask-matt answers from one-line summaries instead of opening SKILL.md, and agents report the 16 user-invoked skills as not installed.
- `chief-of-staff` loads siblings by `../retro/SKILL.md`, which resolves only in flat installs.
- Docs pages lag the SKILL.md files in several places (label creation, redaction, seam notes).

### pstack

- Five principle bodies omit their core rule. Three principles have no referrer.
- `why`'s "Common Failure Modes" list holds one bullet and looks cut off. `sources/slack.md` skips step 2.
- `worktree-audit.sh` marks a branch with a closed-but-unmerged PR as `safe`, and its transcript lookup only knows Cursor's paths.
- `check-plan.mjs` is called by a path inside the cursor/plugins repo, not the installed plugin.
- Under Claude Code, every cross-family panel (arena judge, interrogate, eval judge, shipping verifier) runs on one model family, which defeats its purpose. The adapter does not say so.
- `make-bot-ui` binds `0.0.0.0` over plain HTTP and installs Tailscale with `curl | sudo sh`.

---

## 9. Decisions I made

Each one stands unless you name it.

1. **Base vocabulary: Matt's.** Options: Matt's (seam, interface, depth, module), pstack's (boundary, layer), or a mix. Took Matt's. It is defined, it bans its synonyms, and your existing rules and installed plugin already use it. pstack's principles read fine with the swap.
2. **Autonomy default: the fact / experiment / decision classifier.** Options: Matt's ask-every-decision, pstack's proceed-and-present, or the classifier. Took the classifier. Your CLAUDE.md already applies it to grilling, it keeps you on the calls only you can make, and it matches the safety rule of confirming irreversible actions.
3. **Principles as one skill, not 24.** Options: 24 user-invoked skills (pstack), 24 model-invoked skills (24 descriptions always in context), or one skill with reference files. Took one skill. It keeps steering by name, costs one description, and the Skill tool can reach it.
4. **Planning: Matt's chain, with pstack's multi-phase plan dropped as the default.** Options: Matt's spec and tickets, pstack's lint-checked plan, both, or neither. Took Matt's. It is lighter, it fits one session per ticket, and your implement-spec rules depend on it. The ten-lane plan stays out unless you want it.
5. **Model diversity by constraint, not vendor.** Options: keep the Grok/Claude split (impossible in Claude Code), drop diversity, or vary constraint and tier. Took constraint and tier. It is the only one that works in Claude Code, and Matt's design-it-twice shows that constraints force divergence.
6. **Port by rewriting names, not by adapter.** Options: install pstack's generated Claude Code copy as is, or fork and rewrite the Cursor names. Took the rewrite. The adapter costs a file read every session and depends on the model applying a mapping table correctly.
7. **Leave out Benny, make-bot-ui, ketchup-video, Matt's `misc/`, and the writing trio.** They are Cursor-only, frozen, or personal to their authors.

---

## 10. Questions only you can answer

1. **Harnesses.** Claude Code on Windows only, or also Cursor or Codex? If only Claude Code, the merge drops every Cursor branch. If more, keep a generator like pstack's.
2. **Issue tracker.** GitHub, local `.scratch/` files, or something else (Azure DevOps, Jira)? Matt's planning chain depends on it, and Matt supports only GitHub, GitLab, and local files first-class.
3. **Who uses it.** Only you, your team, or the public? This sets the bar for docs, versioning, and how far the scope can follow your own taste.
4. **House writing standard.** Should `writing-files` absorb writing-for-agents, technical-writing, and unslop, or call them?
5. **Ponytail versus the laziness principles.** Keep ponytail always-on and point the principles at it, or replace ponytail with the merged principle?
6. **Heavy extras.** Do you want formal verification (TLA+ and Java) and the overnight playbooks (autopilot, shipping, orchestrate) in the first cut, or later?
