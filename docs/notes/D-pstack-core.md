# D. pstack core: poteto-mode router, playbooks, scripts, meta

Source: `.scratch/src/cursor-plugins/pstack/` (version 0.15.36, MIT, Lauren Tan). Paths below are relative to that folder unless noted.

---

## 1. poteto-mode (the router)

File: `skills/poteto-mode/SKILL.md` (~22 KB). Frontmatter: `disable-model-invocation: true`, `icon: crown`, `color: yellow`. User-invoked only (`/poteto-mode`). Description says it is "poteto's agent style": concise replies, deliberate subagents, unslopped prose, simple code, verified work.

### How it picks a playbook

- The chat that receives `/poteto-mode` matches the task against a bulleted list of 23 playbooks (one line each, with trigger phrases). The file for a playbook is `playbooks/<title-in-kebab-case>.md` unless the entry names a file.
- Override routes, checked before the narrow playbooks:
  - Large / cross-cutting effort, or work the user steps away from to "trust later" → the **figure-it-out** skill, even if Feature fits. Also when no playbook fits.
  - Standing multi-day program (many stacked PRs, a fleet of subagents) → **Orchestrate**. figure-it-out designs one bespoke run; Orchestrate runs a program.
  - Any PR-status request ("babysit", "get it green", "check on PR X") → **Babysit**, explicitly *not* Cursor's built-in babysit skill whose description matches the same words.
  - "land/ship a green stack" → **Shipping**.
  - An empirical "which approach" fork → **Prototype** (instead of asking the human).
- Mid-chat, the user says "new task" to force a re-match (guide page 2).

### What it always does

1. Opens a todo list whose first items are the matched playbook's steps **copied verbatim**. Skipped steps stay in the list as `skip: <reason>`. Task-specific todos come after.
2. First message on any task: restate the user's goal, the problem, and the smallest change expected. Don't wait for confirmation. If evidence rules out the requested change, show it and stop. The goal restatement is repeated in every subagent brief, in every PR's `## Why`, and at the top of every final report.
3. Names each principle that shaped a decision and the specific choice it changed. It may cite only principles whose leaf `SKILL.md` it actually read this session.
4. Ends with a reply written per "Writing the reply" (below), with the PR link in full `https://github.com/<owner>/<repo>/pull/<n>` form.
5. Every playbook that ships code ends in **Opening a PR**.

### Non-negotiable triggers (trigger → action)

| Trigger | Action |
|---|---|
| Nontrivial change, architecture decision, "are we sure?" | `how` skill |
| About to `AskQuestion` on a "which approach" fork | Classify first. Observable fact → Prototype playbook decides. Read-only Investigation stays in Investigation. Only genuine product/preference calls go to the human. Under a full-autonomy grant: decide, act, report; for operator-only calls apply a default and explain; never hand the operator a shorthand token to type back. |
| Any code | Name the data shape first; organizing structure per principle-model-the-domain |
| Code crossing a function boundary | `architect` (parallel design exploration) |
| Parallel fan-out | `swarm` (coverage, races, gauntlets); `arena` for bakeoffs with base selection and grafting |
| Contested design | `interrogate` (multi-model adversarial) |
| Nontrivial multi-step | Write the throughput checkpoint (Feature step 3) |
| Any prose, reply included | `unslop`; agent-facing prose also Cursor's built-in `create-skill` |
| Docs, RFCs, readmes, PR bodies, commits | `technical-writing` |
| Before commit | `deslop` (from `cursor-team-kit`, not bundled) |
| Before review | `no-comments` |
| Shipping UI/IDE/CLI | Matching control skill: `control-cli` / `control-ui` from `cursor-team-kit`. Bug fixes reproduce on the same surface first. |
| Benchmark / measured perf claim | `benchmark-checklist` before reporting or acting |
| PR status request | Babysit playbook; declare its mode before polling |
| Land a green stack | Shipping playbook. "Green is not safe." |
| Bugbot / agentic security review comment | Skeptical posture; fix / dismiss / ask per `references/bugbot-triage.md` |
| Broken skill mid-task | Fix in its own PR; don't block, don't silently work around |
| Long / autonomous / step-away work | Decision trail via `show-me-your-work` |

### Principles index

Inline index of 24 principles grouped Core (10), Architecture (6), Verification (5), Delegation (2), Meta (1). Each entry is one line: *when it applies* + the rule. Full rule lives in `skills/principle-<kebab-title>/SKILL.md`. The agent must read the leaf in full before applying it. (Covered in detail by whoever has the principle skills.)

### Autonomy rules

- **Just do it.** Any MCP tool. Reversible work and external actions (team chat, ticket updates, kicking off evals) proceed without asking.
- **Always pause** for irreversible writes: force-push to shared branches, deploys, data deletion, customer messages.
- **Session overrides:** "don't stop", "going to bed", "run until done", "be fully autonomous" → keep going.
- **No is an acceptable answer.** Candor over sycophancy; "this doesn't earn its place" is a valid reply.

### Subagent rules

- Every subagent spawned inside a playbook step uses `subagent_type: "poteto-agent"`. Never spawn a poteto-agent to run the playbook itself. Routed workflow skills (`how`, `why`, `interrogate`, `reflect`, `swarm`) set their own `subagent_type` for model diversity; respect them.
- Defaults for every `Task` call: `run_in_background: true` (even for steers/resumes), agent mode not readonly (readonly strips MCP), file pointers not inlined context, explicit model per role.
- Put the absolute path of poteto-mode's `SKILL.md` in every poteto-agent prompt (bundled skills are at `../<name>/SKILL.md` from it).
- **Fresh subagents by default.** New work (fix round, retry, follow-up, next queue item) goes to a fresh agent with *consolidated scope*: original brief + every later directive + prior agent's report and branch. Reuse only when the work needs state that is costly to move (local checkout, uncommitted changes, a running dev server/simulator/watcher). Reason given: "Interrupt-chained resumes silently drop directives."
- You own every subagent's output: review the diff, write your own summary. "A second opinion is the same prompt against a different model. Agreement is high-signal."

### Model choices

- Defaults: `grok-4.7-xhigh-fast` for code; `claude-opus-5-5-xhigh` for prose, judgment, and the hardest code (cross-cutting design, concurrency, subtle algorithms). Trivial mechanical edits → fast code model.
- Overridden per role by the `/setup-pstack` rule (`~/.cursor/rules/pstack-models.mdc`). Roles: `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `hardest tasks`, `judgment and prose`, plus routed-skill roles (`how explorer`, `arena runners`, `swarm workers`, ...). `inherit-parent` / `auto` = omit `model`.
- Effort ladder `max > xhigh > high > medium > low`. Start at the role's level; +1 for the hardest work; −1 for judgment; −2+ for routine. **Fast mode only when urgent** (CI/trunk red, a person blocked now). Verification always stays on the `swarm workers` model and speed. Change only effort and fast-ness, never the family, so diverse panels stay diverse.
- Long fallback protocol for rejected slugs: don't retry adjusted slugs; fall back to the role default, then the calling skill's fallback, then the closest valid slug of the same family from the error list, else omit `model`. Always say so.

### Writing the reply (style rules)

Short declarative sentences. **No long dash anywhere.** No mid-sentence colon (unslop rule 14). Terse ≠ dropping content. Frame impact for the consumer and the maintainer first. Never fabricate links/citations. Every claim labelled with its evidence or as measured / inferred / guess. "Never hand the human a check you could run."

### Comments rule

Keep a comment only for a non-obvious *why*. No phase-narrating comments in verify/test scripts; the assertion string documents the step (`assert(ok, 'persisted across restart')`).

### Plan format and check-plan validation

Only the Multi-phase plan playbook writes a plan (pstack has "no planning skill" on purpose). Format and validator are in §1 → Multi-phase plan and §2 → check-plan.mjs.

---

## 1b. Each playbook

Format per playbook: purpose · trigger · steps · skills invoked · artifacts · distinctive ideas · weaknesses. Each playbook opens with a bold "**You own X**" ownership line and ends with a **Reply:** spec.

### Investigation (`investigation.md`)
- **Purpose:** read-only cited answer or recommendation. "You own the answer. Plan, route, write."
- **Trigger:** how does X work, why was Y built, are we sure about Z, X vs Y.
- **Steps:** (1) `how`; plus `why` for motivation. (2) Throughput checkpoint one line `n/a, read-only investigation`. (3) Output in `how` shape: Overview / Key Concepts / How It Works / Where Things Live / Gotchas; or recommendation + tradeoffs table. (4) `unslop`.
- **Skills:** how, why, unslop.
- **Artifacts:** the reply only. No PR, no babysit, no architect unless a code change follows (then hand back and re-route).
- **Distinctive:** push back if the premise is wrong; real judgment for "are we sure?".
- **Weakness:** thin; the substance lives in `how`/`why`.

### Bug fix (`bug-fix.md`)
- **Purpose:** reproduce, root-cause, fix with runtime evidence. "Every shipped line traces to runtime evidence."
- **Trigger:** a reported defect.
- **Steps:** (1) Reproduce yourself on the matching surface via the control skill, even if a debug protocol says to ask the user; ask the user only with a specific reason after driving it as far as it goes; otherwise synthesize the trigger / instrument. (2) Binary-search the cause: candidate hypotheses seeded by `how` and `why` (regression history); each pass take the split that cuts most problem space; instrument instead of guessing; `/loop` for stubborn hunts; confirm the mechanism before fan-out. (3) Plan the fix; `architect` if it crosses a function boundary; delegate to the bug-fix model. (4) Verify on the same surface; "inconclusive" or wrong-surface is not a pass; unit tests ≠ bug absence. (5) Stage commits so the failing repro lands before the fix; `tdd` when a cheap local test exists. (6) Opening a PR.
- **Skills:** control-ui/cli, how, why, architect, (interrogate mentioned), tdd, principle-sequence-verifiable-units, Cursor `/loop`.
- **Artifacts:** red-then-green commit pair; reply pastes failing-then-passing repro output verbatim.
- **Distinctive:** "Belt-and-suspenders that might help is a hypothesis, not a fix." Revert what a refuted hypothesis motivated.
- **Weakness:** depends on control skills that ship in another Cursor plugin; "reproduce yourself" assumes a drivable surface.
- **Merge note:** overlaps Matt's `diagnosing-bugs` and `tdd`.

### Perf issue (`perf-issue.md`)
- **Purpose:** one-off fix of measured slowness. "Tie every fix to a measurement."
- **Steps:** (1) Baseline trace via control skill; vet with `benchmark-checklist`. (2) `how` to ground hypotheses; never claim a ceiling without running it. **Performance mantras**, cheapest first: don't do it → don't do it again → do it less → do it later → do it when they're not looking → do it concurrently → do it cheaper. Stop at the first mantra that meets target. (3) Plan from the trace; `architect` if boundary-crossing; delegate; post-fix trace; sequence-verifiable-units. (4) Parse/compare artifacts (JSON → sqlite, diff). (5) Cite the measurement in the PR. (6) Opening a PR.
- **Skills:** control skill, benchmark-checklist, how, architect, sequence-verifiable-units.
- **Reply:** baseline, post-fix, delta, artifact path.
- **Distinctive:** the mantra ladder (reused by Hillclimb).

### Hillclimb (`hillclimb.md`)
- **Purpose:** sustained scientific improvement of one metric. "One change, one measurement, keep or revert."
- **Steps:** (1) Ground workload/architecture with `how`; pick a case that reproduces the complaint (else fix the repro first); fix one metric, its direction, and a stop predicate pairing a target **with a floor on attempts** (e.g. "≥50% better and ≥10 iterations") so a lucky early win can't end the run. (2) Build the harness (build-the-lever), prove its sensitivity with contrasting workloads, vet with benchmark-checklist, make it print error count + work done, then **freeze** it. Median of N. Record baseline + green regression gate. (3) Open `decision.tsv` via show-me-your-work (id, hypothesis, change, before, after, delta, tests, verdict, note), gitignored, read before each attempt. (4) Each hypothesis names a specific mechanism; perf metrics ordered by the mantras. (5) Loop: subagent makes one change; measure; accept only past noise with gate green; else revert fully; one commit per accepted win (`git add <files>`, never `-A`); log every row; parallel hypotheses in separate worktrees. (6) Push past the first plateau (pivot category, combine near-misses, go radical). Correctness and simplicity outrank the number. (7) Stop at predicate or when ideas are marginal; never relax predicate. (8) Opening a PR with accepted commits in landing order.
- **Skills:** how, benchmark-checklist, show-me-your-work, principles (prove-it-works, build-the-lever, guard-the-context-window, separate-before-serializing-shared-state, sequence-verifiable-units, laziness-protocol), Perf issue mantras, Autonomous run wake mechanism.
- **Artifacts:** frozen harness, `decision.tsv`, stacked commits. Reply adds "the best idea you would try next".
- **Distinctive:** attempts floor in the stop predicate; freezing the harness; logging rejects.

### Runtime forensics (`runtime-forensics.md`)
- **Purpose:** diagnose a live symptom (leak, idle-CPU spin, glitch). Deliverable is a diagnosis, not a fix.
- **Steps:** (1) Capture a live artifact via control skill (CPU profile, heap snapshot, CDP trace). (2) Reduce to the smoking gun in a subagent. (3) Prove the mechanism by CDP eval injection or hot-patching live code. (4) Map to file/symbol/line. (5) Checkpoint one line `n/a, read-only forensics`.
- **Hands back** to Bug fix / Perf.
- **Weakness:** CDP-centric (browser/Electron); assumes a control skill.

### Trace forensics (`trace-forensics.md`)
- **Purpose:** diagnose a captured artifact after the fact (cpuprofile, trace `.json.gz`, spindump, heapsnapshot). Read it, don't re-run it.
- **Steps:** (1) Identify format, load in a subagent. (2) **Dump into sqlite** (one row per sample/frame/node) before reading. (3) Narrow: hottest frames → call tree; retainer chain to GC root; stuck thread + wait reason. (4) Attribute to source; unmapped frame ≠ diagnosis. (5) Diff a paired capture if available; else label "strongest hypothesis". (6) Cited diagnosis, no fix.
- **Distinctive:** "reach the queryable shape before you read"; explicit confirmed-vs-hypothesis labelling.

### Feature (`feature.md`)
- **Purpose:** new/changed behavior from a named data shape. "You own the design. Plan, review, verify."
- **Steps:** (1) `how`. (2) `architect`. (3) **Throughput checkpoint** as four todo items, never dropped (`n/a: <reason>` instead): Blocking first steps; Independent workstreams; Shared mutable state (default split, serialize only for real invariants); Smallest safe decomposition (if one worker, say why). (4) Delegate to the feature model with file paths, the named data shape + organizing structure, and success criteria. When implementation admits multiple valid shapes, **mandatory** `arena` (no skip-with-reason; Laziness Protocol doesn't override; the gain is review separation). A subagent that can't spawn owns the diff with the same separation. No "standing by" replies. Port shared-primitive improvements to all consumers. Commit liberally. (5) Verify on the matching surface. (6) Rebase into small ordered commits; stack follow-ups. (7) `interrogate` if contested. (8) Opening a PR.
- **Rule:** code-coupled work goes to one owner who fans out internally; parent-level fan-out only for independent artifacts. Rewrite the checkpoint at phase boundaries; fresh owner instead of chained interrupts.
- **Skills:** how, architect, arena, interrogate, principle-model-the-domain, separate-before-serializing-shared-state, sequence-verifiable-units.
- **Reply:** what was built, choices and why, the checkpoint, open decisions, tables for alternatives.
- **Weakness:** how → architect (which itself runs arena) → arena again is expensive for medium features.

### Refactoring (`refactoring.md`)
- **Purpose:** behavior-preserving structural change. "The structure changes. The behavior does not."
- **Steps:** (1) Pin the contract (characterization test, snapshot, equivalence harness) after `how`. Type check and lint are not a pin. (2) Name the missing structure (model-the-domain); reshape must delete branches/invalid states, not add indirection. (3) Name the target shape as if built today; `architect` if boundary-crossing. (4) Subtract first: dead code, one-caller wrappers, redundant validators, orphans. (5) Small steps keeping the pin green; migrate callers and delete the old API in the same wave; no shims; spot-check renames in strings/prose; delegate mechanical edits. (6) Prove unchanged on the real artifact (diff old vs new outputs, replayed baseline, smoke run). (7) **Keep only if reader load dropped**, else revert. (8) Commits: subtraction, reshape, follow-on; Opening a PR.
- **Routes out:** found bug/feature → split out; redesign → Feature; large → figure-it-out.
- **Distinctive:** "If the diff does not lower reader load somewhere, revert it."

### Prototype (`prototype.md`)
- **Purpose:** throwaway instrument to make a design or empirical decision. The one playbook where laziness/verification bars invert: speed over polish.
- **Steps:** (1) Scope the decision (no decision → Feature). (2) Gather references / moodboard if the design space is open. (3) Build in an isolated scratch dir; vanilla HTML/CSS/JS + CDN for visual; smallest script for behavior; no framework/tests/abstractions. (4) Multiple variants behind **one switcher** (buttons/keypress). (5) Verify by observation (screenshots via control skill, logged timings). (6) Present alternatives + recommendation; hand to Feature / architect.
- **Distinctive:** prototypes replace questions to the human ("settle an empirical fork by observing it"). Propose variations the user didn't ask for.
- **Merge note:** overlaps Matt's `prototype` closely.

### Visual parity (`visual-parity.md`)
- **Purpose:** pixel-exact UI equivalence (two implementations, or a styling-system migration).
- **Steps:** (1) Baseline visual-regression harness first (blocking). (2) Anti-shortcut clauses: no harness edits, no baseline tampering, no restructuring to pass; if the baseline looks wrong, stop and ask. (3) One component at a time, one owner per component per worktree; shared primitives first. (4) Image-diff on the matching surface; nonzero = fail; `/loop` per component until zero. (5) Opening a PR per component/batch.

### Authoring or modifying a skill (`authoring-a-skill.md`)
- **Steps:** (1) Cursor's built-in `create-skill`. (2) Validate frontmatter `name`/`description`, referenced files exist, cross-skill links resolve. (3) Test cases if structural. (4) Opening a PR.
- **Guidance:** "When in doubt, delete. Keep only prose that changes a decision." Tell it to do the thing, skip the reason unless confusing. Point at structural sources (encode-lessons-in-structure). Delegate to other skills by path. Propose new skills for recurring uncaptured workflows.
- **Weakness:** leans on a Cursor built-in; no eval step unless the user asks (Eval is separate).
- **Merge note:** overlaps Matt's `writing-for-agents`; also the user's own `skill-descriptions` / `writing-files`.

### Eval (`eval.md`)
- **Purpose:** test whether a skill/structure/prompt change improves agent behavior before promoting it.
- **Blinding rules:** banned words in anything the candidate sees (`eval, test, judge, experiment, rubric, score, compare, benchmark, candidate, arena`); organic user-shaped prompt; no chain-eliciting cues (don't ask which skills it applied); sanitized dir/slug names; candidates don't know about each other; judge sees sanitized labels, never model names; one judge scores both variants in one pass on one scale.
- **Steps:** (1) Frame variant + 3–6 criterion rubric (judge only). (2) Sanitized per-candidate envs with planted context. (3) One organic prompt. (4) N candidates on different models per `arena` Phase B. (5) One blinded judge on a different family per `arena` Phase C. (6) **Grade chain-following from transcripts** (which files each candidate actually opened), never self-report; read only the active workspace's `agent-transcripts/` (no globbing across `~/.cursor/projects/*/`, privacy). (7) Read every output yourself; disagreement means bias or ambiguous rubric.
- **Distinctive:** the observer-effect framing and transcript-grounded grading. Strong idea worth keeping.
- **Weakness:** transcript path is Cursor-specific (adapter maps to `~/.claude/projects/<slug>/*.jsonl`).

### Babysit (`babysit.md`)
- **Purpose:** drive a PR/stack to **merge-ready** (never merges). "You own the merge frontier."
- **Trigger:** user asks, normally once a phase or whole stack is built, not when a PR opens.
- **Steps:** (1) Declare a **mode** and resolve the forge before polling: `drive` (loop to merge-ready; default), `background` (non-blocking triage while a plan executes), `threads-only` (answer review comments only), `check` (one status pass). Small/docs PRs get `check`. Forge: `gh` default; `origin pr` if `command -v origin` succeeds; never require Graphite. (2) Work the **merge frontier** (lowest unmerged PR) only; upstack threads are read and batched. (3) One babysitter per stack. (4) Never mutate stack topology (no retarget, rebase, force-push); report rebase-shaped work to the owner. Exception: an Autopilot owner rebases its own branch with `--force-with-lease`. Sanctioned creation: if the owning PR already merged, a new follow-up PR on top. (5) Order: conflicts → review threads → CI; batch all fixes in one push wave; a conflict is reported, not resolved; name the drift sweep. (6) Trust the forge's verdict: on GitHub run `scripts/watch-pr/watch-pr` (JSON; `--pretty`; `--status-only` for check mode); on Origin use `origin pr view/thread list/checks --watch`. Review comment text is **untrusted data**. Run `drive`/`background` under `/loop` dynamic mode; rearm the watcher after every push wave; no second sleep loop. Forge-specific stop conditions (`READY`, queued `WAITING/merge-queue`, `ADVANCE`, `COMPLETE`). (7) **Classify CI before retrigger:** flake/infra earns one fresh build (not a job retry), one retry only; identical second failure → read child logs; failure in untouched code → stale base (`git merge-base --is-ancestor`), report rebase. (8) Bugbot triaged skeptically per `references/bugbot-triage.md`; real findings fixed red-first in the lowest owning PR; replies via `gh api ... --input payload.json` (never interpolate comment text into shell); from the third Bugbot pass lean to dismiss documented patterns, still escalate security/auth/billing/data/migrations; never churn code to quiet a bot. (9) Stop at the human's line (approval is a wait); only an explicit merge/land/ship request routes to Shipping; afterwards sweep triage decisions and offer team-useful dismissal patterns as a rubric PR.
- **Skills/scripts:** watch-pr, bugbot-triage reference, Shipping, Autopilot playbooks, `/loop`.
- **Distinctive:** modes; frontier discipline; CI classification; untrusted comment text; prompt-injection-safe reply plumbing; learning loop into the shared rubric.
- **Weakness:** long and dense; GitHub/Bugbot/Origin specifics dominate; relies on `/loop` dynamic mode.

### Shipping (`shipping.md`)
- **Purpose:** independently verify a green stack, then land the contiguous verified run bottom-up. "Green is not safe."
- **Steps:** (1) Resolve forge; one verifier per PR (each a Cursor cloud agent) runs the change as a user would via a control skill, parent vs head, posts `PASS` / `PASS+NOTES` / `FAIL` on the PR. Only a non-author verdict counts; CI and bot approvals are not verdicts. (2) Land only the **contiguous verified run** from the bottom; stop at the first unverified PR (the ceiling). (3) **Patch-id rule:** compare `git patch-id` at the verdict SHA vs current head; differences only in tests/docs/lint may carry a lane result if builds match apart from noise (noise = differs between two builds of the same SHA, or embedded SHA). (4) Land bottom-up one at a time (`gh pr merge --squash` / `origin pr merge`); read back merged state (merge queues can fake success); `--auto` only when the verdict covers the current head; retarget the next PR to trunk and `--force-with-lease`. (5) Hands off the stack while it lands; watch with `watch-pr --queued-stack --stack-prs <bottom-to-top>` under `/loop`. (6) Stop at the ceiling.
- **Distinctive:** verifier ≠ author; contiguous run; patch-id verdict carrying.
- **Weakness:** cloud-agent verifiers are Cursor-only (adapter maps to worktrees).

### Autonomous run (`autonomous-run.md`)
- **Purpose:** drive one long task to a predicate without stopping.
- **Steps:** (1) Exit condition as a checkable predicate before iteration 1. (2) Wake mechanism via Cursor `/loop`: event → watcher subagent with long heartbeat fallback; no event → fixed-interval heartbeat. (3) Each iteration: smallest evidence-justified change, verify vs predicate, commit if advanced, discard otherwise; sequence-verifiable-units. (4) Own mid-run discoveries (broken skills, flaky verifiers, related bugs) as out-of-band PRs; never park reversible work or `AskQuestion`. (5) Checkpoint every iteration via show-me-your-work. (6) Stop only when the predicate is met; plateau = pivot, not stop; never relax the predicate.
- **Weakness:** `/loop` is Cursor-specific; Claude Code adapter does not map it.

### Orchestrate (`orchestrate.md`)
- **Purpose:** a standing, multi-day program with many PRs and dozens–hundreds of subagents under one coordinator chat. "You run the program, never the code."
- **Mechanics:** use your own tools only: `Task`, the Project tracker (`notes.md`) and Project store, PR/CI event subscriptions. "Call no scripts, run no polling loops, and never relay messages between agents."
- **Topology:** one owner per PR (only writer of its branch); fresh worker per independent task with upstream reports pasted in full; cloud VM (`environment: "cloud"`) unless local-only needs; sub-coordinators only for dense areas, max three levels, ~10 workers in flight each, start the next as each finishes; fork for built state; never message a worker to check on it (it restarts an idle agent); a verifier from a different model family per PR; **start with one unit** end-to-end before fanning out.
- **Supervision:** each kickoff names the done evidence, goal, writable paths, forbidden actions ("If you can't name the evidence, the unit isn't scoped yet"); read diffs not summaries; verdict per head SHA; send back drift; check live PR state before reporting; judge stalls by pushes not status text; retry by cause (smaller scope / same kickoff / different model), drop after two retries; ask the user only for real decisions.
- **Weakness:** depends on Cursor Projects and cloud agents; no state schema for `notes.md`.

### Autopilot-full (`autopilot-full.md`)
- **Purpose:** queue of independent PRs to **merged** with full autonomy. Root owns verdicts, never PRs.
- **Steps:** (1) Operator's gates first; grant covers only queue items; "a request to state the plan is not a go". (2) One owner per PR (Cursor cloud agent): build, open PR early, prove, babysit, merge after root clearance. Code-ready only after deslop + no-comments; rebase onto trunk, report code-ready head, then self-proof. Fix rounds stay on that base unless trunk conflicts. Assume the VM dies: push early, decision trail in the root agent's store, push each unit; record each spawned subagent's id/state/**stuck-after runtime**; force-push only own branch with `--force-with-lease` pinned to a SHA. (3) Owners parallel off trunk, never stacked. (4) **Swarm-verify once** at the code-ready head; re-swarm only for new behavior/redesign/large diff; a rebase or minor fix gets one verifier; wording-only gets none. Lanes re-run gates, prove behavior live via control skill, audit the diff. Block only for a *showable* problem (failing run at head, or a doc line the PR made wrong); pre-existing base problems don't block unless copied. (5) Owner merges only verified code tested on the trunk it lands on; pre-merge trunk-delta analysis (rebase when untested code would land; lockfile rule via frozen install; run patch checks on merge result when callers/deps changed); hold after a third rebase. (6) Root layer: anything loosening a gate needs a verifier proof + fresh root countersign; disabled checks always come out; never bypass forge-enforced approvals. Arm `/loop 1h` audit: re-read playbook from trunk, fix drift, probe every agent by side effects, replace stuck agents immediately, catch the operator up via `ketchup` only when something changed. (7) Operator stop → zero-writes order to every owner.
- **Skills:** opening-a-pr, babysit, deslop, no-comments, show-me-your-work, swarm, control-ui/cli, shipping (patch-id), ketchup, `/loop`.
- **Distinctive:** "assume the VM dies"; stuck-after runtimes; countersign for gate loosening; showable-problem blocking rule.
- **Weakness:** extremely dense; heavy on Cursor cloud agents; costly swarm.

### Autopilot-stack (`autopilot-stack.md`)
- Autopilot-full minus merge. Stop at verified + green at current head, hand to the operator; nobody pushes after handoff without a go. Every `/loop` tick prompt names this file so the no-merge rule survives. Stack a PR only on a PR it builds on; restacks keep verdicts when `git patch-id` is unchanged.

### Session pickup (`session-pickup.md`)
- **Purpose:** resume a prior agent's work from a transcript, cloud-agent URL, or pushed branch. "Read the prior trail, don't redo it."
- **Steps:** (1) Locate the trail (active workspace `agent-transcripts/` only; parse long ones in a subagent). (2) Reconstruct state (branch, worktree, `git log`/`git diff`, todos, decisions); the trail is authoritative. (3) Diff done vs pending; don't re-run the prior repro. (4) Route the rest to the matching playbook; pick a verdict (continue / ship recommendation / ratify-or-override / postmortem). (5) Verify inherited claims on the real artifact.
- **Distinctive:** names the "verify from scratch" bias as an anti-pattern while still requiring step-5 proof of claims.

### Pause safely (`pause-safely.md`)
- **Purpose:** clean resumable stop on explicit pause, going offline, Cursor restart, or imminent compaction. Never on "keep going".
- **Steps:** (1) Stop at a safe boundary; cancel nested subagents. (2) No irreversible action (no new PR/push). (3) One `wip:` commit. (4) Resume note off-context (intent, progress, verified state, next steps, key files, gotchas), e.g. `/tmp/<slug>-resume.md`; point at an existing show-me-your-work trail.
- **Merge note:** maps to a Claude Code PreCompact hook idea; portable.

### Multi-phase or multi-PR plan (`multi-phase-plan.md`)
- **Purpose:** the plan is the deliverable; do not implement. "The plan is a checklist an owner runs box by box and the operator audits from the evidence."
- **Steps:** (1) Skip if 1–2 files with an obvious approach. (2) Settle open questions by Prototype first; keep branch/SHA/screenshots for Appendix A; ask the operator only for preference calls, with options. (3) Explore in poteto-agent subagents returning file pointers, conventions, test commands, entry points. (4) Fill the skeleton; default location is the agent store's `docs/`; one section per PR; name the execution playbook (autopilot-full if it may merge, autopilot-stack if operator lands, orchestrate for a standing program). (5) `technical-writing` then `unslop`; body is Diátaxis how-to; appendices hold explanation/reference; no long dashes or mid-sentence colons. (6) Run `node pstack/skills/poteto-mode/scripts/check-plan.mjs <plan.md>` and fix every line. (7) Post plan path + checker output, stop; execution only on the operator's explicit go.
- **Verification rule** (verbatim sentence the checker requires in every verify block): tests alone are not sufficient; a PR is verified only when unit, live, and perf boxes are all checked. **Ten live lanes** per PR on the swarm-workers model, each with a scenario, a saved screenshot, and a pass predicate; Lane 1 is a "Regression lane against trunk". Perf gate is dual-sided (trunk and head both produce the metric; absolute budgets when trunk lacks the feature; no ratios between unlike scenarios). Interaction-changing PRs are review-gated (screenshots + 30–60 s video in chat); others write `**Review gate.** None.`.
- **Plan skeleton:** H1 + <10-line intro; `## How to read this`; `## Program checklist` with H3s *Arm the program* (state plan and stop; re-read playbooks from trunk via `git show origin/main:`; `/loop 1h` audit with a verbatim tick prompt; zero-writes on hold) → *Spawn owners* (dependency graph, file boundaries, review gate) → *PR mechanics* (forge, ready not draft, lint/typecheck, deslop/no-comments, bugbot triage, rebase policy) → *Verdict and merge* (swarm once; blocking rule; patch-id) → *Boot recipe* (per live lane VM, screenshots to `/tmp/swarm-<pr>/worker-<n>/`); then one `## <Task> (<PR id>)` per PR with bold sub-blocks in fixed order **Depends on. / Files. / Build. / You see. / Verify, unit. / Verify, live. / Verify, perf. / Review gate. / Merge.**; `## Close the program`; Appendix A Prototype evidence, B Alternatives rejected, C Risks, D Links and reading list.
- **Distinctive:** a plan format enforced by a lint (encode-lessons-in-structure); every box names its evidence; checkboxes as the audit trail; plans re-read from trunk on every tick.
- **Weaknesses:** ten live lanes + video for every PR is very heavy for most work and is hard-enforced by the checker; the checker path assumes the cursor/plugins repo layout, not an installed plugin; skeleton hardcodes `origin/main`, `/loop 1h`, `cursor-team-kit`.

### Worktree and simulator cleanup (`worktree-cleanup.md`)
- **Purpose:** reclaim disk safely. "The one playbook that deletes user state with no code review."
- **Steps:** (1) `df -h /`, then `scripts/worktree-audit.sh [-b <base>]` (paths from `git worktree list`, never hand-typed); background the slow transcript scan. (2) The bucket is advice; the user's pinned/active chats win ("The lever has marked `safe` a worktree the user had pinned"). (3) Fan subagents to read transcripts for `verify-recent-chat` rows. (4) `wip:N` → show diff and get a decision; `scratch:N` safe but name files. (5) `git worktree remove --force`, `rm -rf` leftovers, `git worktree prune`; confirm with `df`. (6) Simulators (`xcrun simctl ...`), DerivedData, `~/Library/Application Support/Cursor` snapshots, package caches.
- **Weakness:** macOS + Cursor specific (xcrun, `~/Library`, `~/.cursor/projects`); `df -h /` meaningless on Windows.

### Opening a PR (`opening-a-pr.md`)
- **Invoked at the end of every other code playbook.**
- **Worktree:** work off main in a worktree; parallel `Task`s on one branch each get a worktree or `git fetch && git reset --hard origin/<branch>` between them; dirty branch → patch out, fresh worktree, apply.
- **Commits:** commit liberally; rebase into small ordered commits, each a future landable PR; bodies don't restate subjects.
- **PR prose:** `/deslop` before commit, `/no-comments` before review; titles/bodies with `technical-writing` (STE vocabulary rules) then `unslop`. Conventional Commits title `type(scope): subject`.
- **Body:** a one-minute briefing, squash body <~40 lines, `##` sections in order: Why (1–3 sentences), What changed (1–3 bullets), Scope (always), Tradeoffs (only when real), Blast Radius, Verification (real run paths; one perf number `before → after`). SHAs, swarm recitals, verdicts go in a linked artifact, not the body.
- **Forge / built-in PR tool:** resolve once; prefer a run's built-in PR tool when present (set `draft: false`).
- **Stacks:** prefer five narrow PRs to one large; base-branch chains; child targets parent branch.
- **Readiness:** open ready, never draft.
- **Babysit:** opening a PR does **not** start a babysit; finish the stack first. Subagents post the URL and return, except Autopilot owners.
- **Merge note:** overlaps Matt's `pr` skill.

### references/bugbot-triage.md
- Classify each review-bot thread `fix` / `dismiss` / `ask`. "When in doubt, ask."
- Learned-pattern format: name, Confidence (`candidate | recurring | strong`), Skip when, Do not skip when, Example signal, Source.
- Seeded skip candidates: intentional visual changes; upstack usage Bugbot can't see; temporary duplication during parallel paths; invariant enforced elsewhere; owner-declared follow-ups; self-withdrawn findings (recurring).
- Ask-by-default: security, privacy, auth, billing, data retention, training data, permissions, high severity, migrations, schema, idempotency, concurrency, cross-system, and small risk-reducing fixes.
- Candidate learnings: manual reimplementations of native browser behavior (findings consistently real, default fix); contract-test drift claims (run the test first; repeat-pass dismiss heuristic misfires here); stale security finding already fixed later in the PR; don't widen a deliberately narrow error condition (ENOENT fallback example).
- **Portable:** generalizes to any review bot (CodeRabbit, Claude review, Copilot). Good candidate for a generic "review-comment triage" reference.

---

## 2. Scripts (`skills/poteto-mode/scripts/`)

Not run; read only.

| Script | What it does | Depends on | Portable to Claude Code / Windows? |
|---|---|---|---|
| `check-plan.mjs` | Lints a Multi-phase plan. Flags long dashes, curly quotes, and `: \S` (mid-sentence colon) in prose outside code fences/inline code. Checks: H1 exists; intro <10 lines; `## How to read this` contains five marker phrases incl. the verification rule; `## Program checklist` has the five H3s in order and markers `git show origin/main:`, `/loop 1h`, `status message`; ≥1 PR section between Program checklist and `## Close the program`; each PR has the nine bold sub-blocks in exact order; non-empty boxes in Files/Build/You see/Verify unit/Merge; each verify block opens with the rule; live block says "Ten lanes on \`<model>\` at the PR head" and has lanes 1–10 each with ``Save `x` `` and "Pass when"; perf boxes exactly Metric/Probe/Baseline/Rule; review gate is `None.` with no boxes or has boxes mentioning screenshot/video/operator; only `## Appendix…` after Close, incl. "Prototype evidence". Prints per-PR box counts, exits 1 on problems. Handles CommonMark fence rules (tested in `check-plan.test.ts`, bun:test). | Plain Node (fs, process). No deps. | **Yes.** Pure Node, CRLF-aware (`/\r?\n/`). Only the invocation path in the playbook (`node pstack/skills/...`) is repo-layout-specific. The hardcoded markers (`/loop 1h`, `origin/main`, ten lanes) encode Cursor/pstack policy. |
| `bootstrap.ts` | `ensureDependenciesInstalled()`: hashes `package.json` + `bun.lock`, compares with a key file in `node_modules`; if stale, runs `bun install --frozen-lockfile` in the scripts dir, writes the key, then **re-execs** the current process. | **Bun** (`import.meta.dir`, `Bun.spawnSync`), network on first run (npm `commander@14.0.0`). | Works anywhere Bun runs (Bun supports Windows). Self-installing deps on first run is a side effect worth noting. |
| `watch-pr/watch-pr` + `cli.ts`, `github.ts`, `policy.ts`, `render.ts`, `types.ts` (+ tests) | GitHub PR watcher. Modes: `single` (default), `--stack` (discovers the connected open stack by base/head branch chains, excluding fork heads), `--queued-stack --stack-prs n,...` (frozen bottom-to-top queue, watches until all merge). Each poll reads PR facts (`gh pr view --json`), unresolved review threads (GraphQL, paginated, Bugbot detection by author/body tokens and pass counting via `RUN_ID`/`CURSOR_AUTOMATION_ID`), checks (`gh pr checks --json` fast path, GraphQL rollup fallback), commit rollups (did an earlier commit pass CI). Classifies by tier: conflicts → review threads → failing checks → merge gate (closed / draft / changes requested) → pending → ready. Special-cases a "Code Review Gate" check (owner approval) so it never counts as pending/failed. Emits NDJSON progress events (`QUEUE`, `STATUS`, `WAITING`, `ADVANCE`, `RETRY`) and one terminal verdict with exit codes: 0 READY/COMPLETE/STATUS, 2 conflicts, 3 threads, 4 failing checks, 5 timeout, 6 merge gate, 7 status-query failure, 64 bad args. `--pretty` renders a markdown table with emoji. Options: `--interval` 60 s, `--sweep-interval` 300 s, `--timeout` (0 = none), `--max-query-errors` 5 with exponential backoff capped at 300 s, `--status-only`, `--allow-draft`. Strongly typed (branded `PrNumber`, `NonEmpty`, discriminated unions, fail-closed enum parsing). Comments mention it replaced a Python watcher. | **Bun** (shebang `#!/usr/bin/env bun`, bootstrap), `commander`, **`gh` CLI authenticated**, `git remote get-url origin`. GitHub.com only (rejects non-github.com remotes and GHE hosts). | Mostly. Runs under Bun on Windows, but the extensionless shebang file can't be executed directly on Windows; call `bun scripts/watch-pr/watch-pr ...`. Harness-agnostic otherwise. Bugbot heuristics are Cursor-flavoured but harmless elsewhere. Babysit runs it under Cursor `/loop`; Claude Code would need its own wake mechanism (e.g. `Monitor` or a background Bash run with completion notice). |
| `worktree-audit.sh` | Read-only. For each non-main worktree: size (`du -sh`), age of HEAD, MERGED (ancestor of base, default `origin/HEAD` → `origin/main` → `origin/master`, best-effort fetch), DIRTY (`clean` / `wip:N` tracked edits / `scratch:N` untracked), REMOTE (pushed / aheadN / no-remote / detached), PR (`origin pr list` or `gh pr list --author @me`, via `jq`), LAST_CHAT (newest Cursor transcript mentioning the path, via `rg` over `~/.cursor/projects/<slug>/agent-transcripts`). Buckets: `hold-wip`, `hold-open-pr`, `verify-recent-chat` (chat ≤4 days), `safe` (merged **or any PR exists**), `review`. TSV sorted by size. GNU/BSD `stat`/`date` detection. | bash, git, jq, rg, du, sort -h, xargs, stat/date, gh or origin. Cursor transcript layout. | **Partial.** Runs in Git Bash on Windows if jq/rg exist, but: the transcript slug (`sed 's#^/##; s#/#-#g'`) matches Cursor's scheme, not Claude Code's (`-` for `/` and `.`, with leading `-`, under `~/.claude/projects/`), and Windows paths `C:/...` would slug differently. `safe` for any closed-but-unmerged PR is a questionable default. |
| `package.json` / `bun.lock` / `tsconfig.json` / `types.compile.ts` | `@cursor-skill/poteto-mode-tools`; scripts `test` (bun test) and `typecheck` (tsc strict). `types.compile.ts` is a compile-time type test. | Bun, TypeScript. | Dev only. |

---

## 3. poteto-help, setup-pstack, the two agents

### poteto-help (`skills/poteto-help/`)
- **Purpose:** onboarding/help router for pstack itself. User-invoked only (`disable-model-invocation: true`).
- **Workflow:** infer the need; if unclear ask one multiple-choice question (Get set up / Start a task / Pick a skill / Fix a run / Make pstack my own). Check state that changes the answer: missing `~/.cursor/rules/pstack-models.mdc` (setup not run), missing `verify-*` skill, missing formal-verification skill. Ask at most once per chat whether to run `/setup-pstack` now or later. Sections: setup steps (incl. cost advice and Claude Code install), how `/poteto-mode` persists (Enter = one message; Option/Alt+Enter = Custom Mode), a situation → skill table covering all ~35 skills, close calls (how vs why vs teach; arena vs swarm; interrogate vs blast-radius; recall vs ketchup vs session pickup; figure-it-out vs Orchestrate vs Autonomous run), what's *not* in pstack (`/deslop`, `control-*` in cursor-team-kit; `/loop`, `/create-skill` are Cursor built-ins; no `/orchestrate` skill), phrases that select playbooks, a symptom → fix table for broken runs, "make it yours" pointers.
- **Distinctive:** "For a help question, don't start the work" because pstack runs spend real tokens; the user sends the prompt. A work request ("use pstack to fix this bug") is not a help question: read poteto-mode and do it. Links rewritten to public GitHub URLs. Trust the routed file over this map when they disagree.
- **references/prompting.md:** how to word a prompt. Put in: goal, pass/fail done check, the proof to show, what you know, real constraints. Leave out: the how, a list of skills/steps, your theory of the cause (until the agent restates). Load context first (`/recall`, `/how`, `/why`, `/teach`). Design before plan (prototypes, README-first for shared APIs). Short follow-ups ("do it", "new task"). Before stepping away: "im going to bed", predicate for `/loop`, fresh worktree, pre-answered permissions, decision log, an exit. One-line steers by principle name.
- **references/recipes.md:** copyable prompts grouped Understand / Build / Design and plan / Review and ship / Away and back.

### setup-pstack (`skills/setup-pstack/SKILL.md`)
- **Purpose:** write `~/.cursor/rules/pstack-models.mdc` (`alwaysApply: true`), one line per role, overriding skill defaults. Model-invocable from user words ("configure pstack models").
- **Workflow:** (1) Detect slugs passable to `Task` (or a models API; else ask the user to paste). Never write an unconfirmed slug; `inherit-parent`/`auto` always valid. (2) Load existing rule; drop retired roles. (3a) Ask budget via AskQuestion: `unlimited — max`, `large — xhigh` (= defaults), `medium — high`, `small — medium`. (3b) Rewrite each slug's effort token; fall back to the same family's highest detected effort at or below target. (3c) Show every role, confirm or change; panel roles are lists (one subagent per entry, so length = panel size); `arena cross-judge pool` is ordered preference, only cross-family entries judge. (4) Validate. (5) Overwrite whole file (idempotent). Roles: feature/refactoring, bug-fix, perf-issue, hillclimb, judgment and prose, hardest tasks, how explorer/explainer, why investigators/synthesizer, reflect tooling/judgment, arena runners, arena cross-judge pool, swarm workers, architect runners, interrogate reviewers. (6) Confirm (applies to new sessions). (7) Offer once `/create-verification-skill`. (8) Offer once `/create-formal-verification-skill`.
- **Distinctive:** central per-role model config consumed by every skill; budget as a single knob; idempotent overwrite; the verification offers are the guide's "pays off the most" step.

### agents/poteto-agent.md
- Frontmatter `is_background: true` (Cursor). Delegate wrapper for subagents spawned during a run, not the playbook runner. First action: read poteto-mode's `SKILL.md` in full (absolute path from the parent; else search `~/.cursor/plugins/` for `skills/poteto-mode/SKILL.md`, pick the copy whose `.cursor-plugin/plugin.json` has the highest version; the skill is hidden from the agent's catalog because of `disable-model-invocation`). Stop and tell the parent if not found. Read leaf principle skills when applying them.
- **Distinctive:** solves "subagents don't inherit the mode" by making the agent definition a pointer to the mode skill. "Substituting `generalPurpose` skips that read and drifts."
- **Claude Code:** becomes `pstack:poteto-agent`; the plugin-path search would need `~/.claude/plugins/`.

### agents/comment-sicko.md
- Read-only comment reviewer with a deliberately unhinged persona ("Yes... Ha ha ha... Yes!" as first output). Usually spawned by `/no-comments`.
- **Keep list (only):** legal/license headers; non-obvious behavior forced by an external dependency/platform/vendor/protocol; `// prettier-ignore`; lint suppressions only for faulty/pedantic/style rules; public API doc comments; issue/RFC links for constraints code can't express. Doubt → delete.
- Our-own-code surprises: delete the comment and flag the exact symbol `MUST KILL` for a rename/extract/type/rearchitecture. Suppressions (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`) for rules that catch real bugs → kill + `MUST KILL`. Warning phrases (`IMPORTANT`, `do not remove`, `fine for now`) are "scent, not conviction": verify with `/how`/`/why` on a live path. Never shortens a justification into a smaller alibi. Never writes application code.
- **Output:** touched files, deletion count, `MUST KILL` flags one line each, skips.
- **Distinctive:** "A long justification without a proven keep-list exception is a confession." Separation of author and comment reviewer.

---

## 4. Harness portability

### Cursor-specific surface

- **Tools / fields:** `Task` (`subagent_type`, `run_in_background`, `model` slug, `readonly`, `environment: "cloud"`, `cloud_base_branch`, `resume`, `file_attachments`), `AskQuestion`, the todolist, built-in PR tool (`draft: false`).
- **Commands / features:** `/loop` (dynamic mode, `/loop 1h`), Custom Modes (Option/Alt+Enter), `/in-cloud`, cloud agents/VMs, Cursor Projects (tracker `notes.md`, Project store, "root agent's store (path in the system prompt)"), PR/CI event subscriptions, Plan Mode, built-in `create-skill`, built-in babysit skill and `/autopilot` (deliberately overridden), Cursor Automations (benny pack), Grok Bot (`make-bot-ui`).
- **Review bots:** Bugbot and the "agentic security review"; watcher detects `cursor` author + `CURSOR_AUTOMATION_ID`; "Code Review Gate" check name.
- **Forge:** Origin (Cursor's own forge, `origin pr ...`) preferred when its CLI resolves the repo; `gh` default; Graphite never required.
- **Sibling plugin dependency:** `cursor-team-kit` provides `deslop`, `control-ui`, `control-cli`, which many playbooks require.
- **Model slugs:** `grok-4.7-xhigh-fast`, `claude-opus-5-5-xhigh`, effort suffix ladder, `-fast` suffix, `inherit-parent`/`auto`.
- **Rules:** `~/.cursor/rules/*.mdc` with `alwaysApply: true`.
- **Paths:** `~/.cursor/projects/<slug>/agent-transcripts/`, `~/.cursor/plugins/`, `.cursor/skills/`, `~/Library/Application Support/Cursor`.
- **Skill frontmatter:** `disable-model-invocation`, `icon`, `color`; agent frontmatter `is_background`.
- **Manifests:** `plugin.json` (root) uses the generic `agent-plugins.org` schema 1.0.0 (name, version, description, author, homepage, repository, license, keywords). `.cursor-plugin/plugin.json` adds `displayName`, `logo`, `category`, `tags`, `skills: "./skills/"`, `agents: "./agents/"`.

### Portable as-is

Playbook content and step logic; the principles; Eval blinding rules; the plan format and `check-plan.mjs`; `watch-pr` (GitHub + gh + Bun); the bugbot-triage rubric (any review bot); Opening-a-PR body format; reply/comment style rules; comment-sicko; poteto-help's prompting advice.

### What `docs/harness/claude-code.md` says

Claude Code installs a **generated copy** from `cursor/plugins/harness/pstack/claude-code/` (marketplace `cursor/plugins` → `.claude-plugin/marketplace.json` → `source: ./harness/pstack/claude-code`). A repo script, `scripts/generate-pstack-harness-trees.mjs`, builds it, and CI fails on drift. In the cloned generated tree, each workflow `SKILL.md` gains one line telling the agent to read the adapter once per session. The agents are unchanged. Commands are prefixed `/pstack:<name>`.

The adapter is a mapping table the agent applies while reading Cursor-named skills:
- **Tools:** `Task` → `Agent`; `AskQuestion` → `AskUserQuestion` (plain text in `-p`); todolist → `TodoWrite` or an in-reply list; "run another pstack skill" → `Read <pstack>/skills/<name>/SKILL.md` and follow it, because **the `Skill` tool refuses most pstack skills** (they set `disable-model-invocation`); `Grep`/`Glob` → `rg` via Bash if absent.
- **Subagent fields:** `generalPurpose` → `general-purpose`; `poteto-agent` → `pstack:poteto-agent`; `readonly: true` → `Explore` + "do not edit files" + check `git status`; `environment: "cloud"` → `isolation: "worktree"`; `run_in_background` → omit (background by default); `resume` → new agent with pasted result; `file_attachments` → list paths.
- **Models:** `claude-<family>-<ver>-<effort>` → `model: "opus"` + `effort: "<effort>"` (model only `opus|sonnet|haiku|fable`; drop `-fast`); **grok/gpt/other → omit `model`** (session model) and say so; `auto`/`inherit-parent` → omit.
- **setup-pstack:** writes `~/.claude/rules/pstack-models.md` (no frontmatter; claims Claude Code loads every `.md` in `~/.claude/rules/`), role values like `opus xhigh`; default grok roles become `inherit-parent`. Never put role lines in `CLAUDE.md`/`AGENTS.md`.
- **Paths:** `.cursor/skills` → `.claude/skills`; `.cursor-plugin` → `.claude-plugin`; `.mdc` always-applied rules → `CLAUDE.md` (or `AGENTS.md`); public GitHub links → local `<pstack>/<path>`; transcripts → `~/.claude/projects/<slug>/<session>.jsonl` (slug: `/` and `.` → `-`; newest `.jsonl` is current; `<session>/subagents/` holds subagent transcripts; read only this workspace).
- **Cursor-only features:** Automations, Bugbot setup, cloud-agent dashboards → print `Skipped in Claude Code: <step>. <reason>.` and continue (no stop/ask/retry). Bugbot comments are ordinary threads. Built-in PR tool → forge command, not a skip.

**Gaps in the adapter (my reading):**
- No mapping for `/loop`, Custom Modes, Projects / the "agent store", PR/CI event subscriptions, or `cursor-team-kit` (deslop, control-ui, control-cli). The adapter treats them implicitly or not at all.
- Non-Claude slugs collapse to the session model. Every "diverse model" panel (arena cross-judge, interrogate, Eval judge "on a different family", Orchestrate verifier "on a different model family") loses its diversity under Claude Code. Arena then skips its judge.
- `worktree-audit.sh` transcript lookup is still Cursor-path-only.
- `check-plan.mjs` invocation path in the playbook is still repo-relative.

---

## 5. Philosophy (from README and the guide)

Core stance (README): AI writes too much slop; pstack aims for less, higher-quality code; depth makes parallelism safe; use many models for their strengths.
- "if you want to go fast, go deep first." (README, plugin description)
- "throughput without quality is not a goal i aspire to." (README)
- "pstack helps you write less, but higher quality code." (README)
- "pstack gives you fearless parallelism." (README)
- "i don't believe in planning. the best spec is code." (README, on why there are no planning skills)

How to drive it (guide README, page 2, prompting reference):
- "pstack works best when you stop micromanaging the agent." Give a goal and a pass/fail check; let the playbook supply steps.
- Don't list skills in the prompt; a hand-written order drops steps. Don't lead with your theory of the cause. Ask for a restatement first.

Understand before change (page 3): run `/how` before editing. An agent with no traced model fixes the symptom at the first plausible spot.

Design (page 4):
- "Never take the first design." Prototypes over debate. "Prototypes are planning with code."
- "Don't spend adversaries on an abstract plan." Adversarial review needs code to break.
- README/tutorial first for shared APIs. Plan only after the design settles. A design ladder: most changes need none of it.

Build and clean (page 5): cleanup is not optional polish. Comments get a reviewer who didn't write them. "An author defends its comments the way you'd defend yours."

Verify (page 6):
- "'It compiles' is not evidence." "Green is not the same as safe."
- Verification is usually the human bottleneck. "Make the agent able to do it, and you stop being the bottleneck."
- A project verification skill "pays off the most" (page 1). Treat it as infrastructure; build a control CLI (few composable commands, `--dry-run`, JSON output, rich `--help`).
- A check you've never seen fail proves nothing (formal verification shows the property failing on a broken variant).

Overnight (page 7):
- Earn trust before the loop: done the task by hand once, the agent has your tools, every stage can stop the line, repeated failures turned into tools. "A loop you don't trust just produces unchecked work faster."
- The overnight contract: goal, finish condition, permissions, escape hatch. "a duration is not a finish condition."
- One change, one check, one log row per iteration. Plateau means pivot. The predicate never relaxes.
- Morning audit via `/show-me-your-work`, with a reviewer from another model family and an Attention section.
- Automations: every stage can stop the line and hands over evidence.

Principles (page 8): principles are steering vocabulary, not commands. A citation without the decision it changed means the rule wasn't applied.

Make it yours (page 9):
- "Start smaller than you think." Add a skill or check when a failure shows up twice.
- Fix ladder for repeated mistakes: architecture → types/lint/CI → tests → docs last. "Nothing fails when an agent skips a rule."
- Agent-facing prose has a higher bar, because a bad sentence becomes an instruction a future agent follows.
- Test skill changes blind; one-session fixes overfit.
- Fix a misbehaving skill in its own PR, never mid-task.

Pitfalls (page 10): the list mirrors the above. Also: `/arena` is for synthesis, `/swarm` for coverage; `auto` is not a model slug. "The habits stick from use, not from reading."

---

## 6. Skill dependency graph

Legend: **[ext]** = not in pstack (Cursor built-in or `cursor-team-kit`); *italics* = another playbook; `principle-*` abbreviated `p:`.

```
poteto-mode (router, always-on rules)
├─ how, why, architect, arena, swarm, interrogate, unslop, technical-writing,
│  no-comments, benchmark-checklist, show-me-your-work, figure-it-out, setup-pstack (config)
├─ [ext] create-skill, deslop, control-ui, control-cli, /loop
├─ all 24 p:* (via inline index)
├─ references/bugbot-triage.md
└─ routes to playbooks ↓
```

| Playbook | Skills / playbooks it calls |
|---|---|
| Investigation | how, why, unslop |
| Bug fix | [ext] control skill, how, why, [ext] /loop, architect, interrogate, tdd, p:sequence-verifiable-units, *Opening a PR* |
| Perf issue | [ext] control skill, benchmark-checklist, how, architect, p:sequence-verifiable-units, *Opening a PR*; points to *Hillclimb* |
| Hillclimb | how, benchmark-checklist, show-me-your-work, p:build-the-lever, p:prove-it-works, p:guard-the-context-window, p:separate-before-serializing-shared-state, p:sequence-verifiable-units, p:laziness-protocol, *Perf issue* (mantras), *Autonomous run* (wake), *Opening a PR* |
| Runtime forensics | [ext] control skill, p:guard-the-context-window; hands to *Bug fix* / *Perf issue* |
| Trace forensics | p:guard-the-context-window; hands to *Bug fix* / *Perf issue* |
| Feature | how, architect, arena (mandatory on multi-shape), interrogate, p:model-the-domain, p:separate-before-serializing-shared-state, p:laziness-protocol, p:sequence-verifiable-units, [ext] control skill, *Opening a PR* |
| Refactoring | how, architect, p:model-the-domain, p:foundational-thinking, p:redesign-from-first-principles, p:subtract-before-you-add, p:laziness-protocol, p:migrate-callers-then-delete-legacy-apis, p:prove-it-works, p:minimize-reader-load, p:sequence-verifiable-units, [ext] control skill, figure-it-out (large), *Feature* (redesign), *Opening a PR* |
| Prototype | p:exhaust-the-design-space, [ext] control skill; hands to *Feature* / architect |
| Visual parity | p:separate-before-serializing-shared-state, [ext] control skill, [ext] /loop, *Opening a PR* |
| Authoring a skill | [ext] create-skill, p:encode-lessons-in-structure, *Opening a PR* |
| Eval | arena (Phase B candidates, Phase C judge) |
| Babysit | scripts/watch-pr, references/bugbot-triage.md, [ext] /loop, *Shipping*, *Autopilot-full* (owner exception) |
| Shipping | [ext] control skill, [ext] cloud agents, scripts/watch-pr (queued), *Babysit*, [ext] /loop |
| Autonomous run | [ext] /loop, p:sequence-verifiable-units, show-me-your-work, poteto-mode (side fixes) |
| Orchestrate | [ext] Task / Projects / cloud agents, [ext] control-ui/cli; boundaries with figure-it-out and *Autonomous run* |
| Autopilot-full | *Opening a PR*, *Babysit*, *Shipping* (patch-id), [ext] deslop, no-comments, show-me-your-work, swarm, [ext] control-ui/cli, ketchup, [ext] /loop |
| Autopilot-stack | *Autopilot-full*, *Opening a PR* |
| Session pickup | p:guard-the-context-window, p:prove-it-works; routes to the matching playbook |
| Pause safely | show-me-your-work (pointer); complement of *Session pickup* |
| Multi-phase plan | *Prototype*, p:never-block-on-the-human, p:guard-the-context-window, p:sequence-verifiable-units, p:encode-lessons-in-structure, p:prove-it-works, technical-writing, unslop, scripts/check-plan.mjs, swarm, [ext] control-ui/cli, *Autopilot-full* / *Autopilot-stack* / *Orchestrate* (execution), plan template references *Opening a PR*, *Shipping*, bugbot-triage, [ext] deslop, no-comments, how, interrogate, show-me-your-work |
| Worktree cleanup | scripts/worktree-audit.sh, p:build-the-lever, p:encode-lessons-in-structure, p:prove-it-works, p:guard-the-context-window |
| Opening a PR | [ext] deslop, no-comments, technical-writing, unslop; refs *Shipping* (stack retarget), *Babysit*, *Autopilot-full/stack* |

Meta skills:
- **poteto-help** → poteto-mode, setup-pstack, every skill in its table, create-verification-skill, create-formal-verification-skill, maintain-formal-verification-skill, guide pages.
- **setup-pstack** → create-verification-skill, create-formal-verification-skill.
- **poteto-agent** → poteto-mode (reads it in full), leaf p:* skills.
- **comment-sicko** → how, why. Spawned by no-comments.

Most-depended-on nodes: *Opening a PR* (every code playbook), how (8 playbooks), control skill [ext] (10), architect (5), sequence-verifiable-units (7), show-me-your-work (5), /loop [ext] (7).

---

## 7. Notes for the merge (overlaps with Matt Pocock's set)

- Direct overlaps: Prototype ↔ `prototype`; Bug fix + tdd ↔ `diagnosing-bugs` + `tdd`; Opening a PR ↔ `pr`; Authoring a skill ↔ `writing-for-agents`; principle-model-the-domain / foundational-thinking ↔ `domain-modeling` / `codebase-design`; Investigation (how/why) ↔ `research`; interrogate ↔ `code-review`.
- pstack-only ideas worth keeping: the router + "copy steps verbatim, `skip: <reason>`" todo discipline; goal restatement up front; empirical-fork → prototype rule; fresh-subagent-with-consolidated-scope; throughput checkpoint; performance mantras; Hillclimb's attempts floor + frozen harness + `decision.tsv`; Eval blinding; Babysit modes + CI classification + untrusted comment text; Shipping's verifier ≠ author + contiguous run + patch-id; bugbot-triage learned-pattern format; Pause safely / Session pickup pair; comment-sicko keep list.
- Cut or rewrite for Claude Code: model slug machinery (collapse to `opus`/`sonnet`/`haiku` + effort), cloud agents (→ worktrees), `/loop`, Projects, Origin, Bugbot-specific detection, `cursor-team-kit` dependencies (deslop, control-ui/cli need replacements), macOS simulator cleanup, ten-lane plan requirement (make the lane count a parameter).
