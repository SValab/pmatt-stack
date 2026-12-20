# A: Matt Pocock engineering workflow skills

Source: `github.com/mattpocock/skills` (plugin `mattpocock-skills` v1.3.2, `.claude-plugin/plugin.json` lists 27 skills).
Files read: `skills/engineering/{ask-matt,wayfinder,to-spec,to-tickets,implement,implement-spec,triage,code-review,pr,retro,setup-matt-pocock-skills}/**` (SKILL.md, siblings, `agents/openai.yaml`), `skills/engineering/README.md`, `docs/engineering/<same>.md`.

Each skill directory has `SKILL.md` + `agents/openai.yaml` (Codex metadata: `display_name`, `short_description`, and `policy.allow_implicit_invocation: false` for every skill that sets `disable-model-invocation: true` in Claude Code). The `docs/engineering/*.md` pages are user-facing companions. They contain a lot of field-report knowledge (known bugs, workarounds) that is **not** in the SKILL.md. Several docs pages contradict the current SKILL.md (noted per skill).

README splits skills into **User-invoked** (`disable-model-invocation: true`) and **Model-invoked**. In my slice only `code-review` and `pr` are model-invoked.

---

## 1. ask-matt

- **Frontmatter:** `description: Ask which skill or flow fits your situation. A router over the skills in this repo.` · `disable-model-invocation: true`. (README phrases it "router over the user-invoked skills".)
- **Purpose:** Hand-written router. You describe your situation; it names the flow / next skill to type, where human decisions sit, and where to clear/compact. It recommends and stops.
- **Workflow:** No numbered steps. It's a map in prose:
  - **Main flow** idea → ship: `/grill-with-docs` (or `/grill-me` with no working dir) → *branch* prototype detour via `/handoff` out → `/prototype` → `/handoff` back → *branch* multi-session? yes: `/to-spec` → `/to-tickets` → `/implement` per ticket (clear between) **or** `/implement-spec`; no: `/implement` in-context → `/tdd` inside, `/code-review` close-out → `/pr` for body → `/retro`.
  - **Context hygiene:** keep grill → spec → tickets in "one unbroken context window"; `/implement` starts fresh per ticket; run `/retro` before clearing (or point it at the log). Smart zone ~150k tokens; if near it before `/to-tickets`, `/compact` at nearest phase boundary.
  - **On-ramps:** `/triage` (only for issues "you didn't create"), `/diagnosing-bugs` (then `/retro`; no-seam finding → `/improve-codebase-architecture`), `/wayfinder` (huge, foggy; hands off to `/to-spec`).
  - **Codebase health:** `/improve-codebase-architecture` → generates an idea for `/grill-with-docs`.
  - **Vocabulary underneath:** `/domain-modeling`, `/codebase-design`.
  - **Phase boundaries:** five options + pointer to PHASE-BOUNDARIES.md (see Pipeline section).
  - **Standalone:** grill-me, grilling, prototype, research, to-questionnaire, wizard, wait-what, teach, writing-for-agents.
  - **Precondition:** `/setup-matt-pocock-skills`.
- **Rule at top:** "Before stating what a skill does or recommending a step be skipped, read that skill's SKILL.md".
- **Artifacts:** none written. Reads other SKILL.md files.
- **Calls / called by:** names everything; calls nothing; called by nothing (user only). Docs: "never a step in a chain".
- **Harness assumptions:** Claude Code slash commands `/clear`, `/compact`; subagents; plugin.json as authority on what's installed.
- **Distinctive:** flows-not-skills framing (main flow + on-ramps + standalone + vocabulary layer); the branch tests are concrete ("working directory?" decides grill-me vs grill-with-docs; "fits one session?" decides grill-with-docs vs wayfinder; "multi-session build?" decides spec+tickets vs direct implement); phase-boundary tree; primary vs secondary source framing; "Mechanical mistakes become deterministic checks; judgement calls become coding standards."
- **Weaknesses (mostly admitted in docs):**
  - Known unfixed bug: skills with `disable-model-invocation: true` are omitted from the injected skill list, so the agent reports them "not installed" (16 of 27 skills carry the flag).
  - Known unfixed bug: answers from its own one-line summaries instead of opening SKILL.md despite the rule (one case skipped `to-spec` and undercounted tickets).
  - Hand-maintained, lags the repo; can't route over third-party/local skills.
  - Prose, not a scannable checklist (open issue).
  - Mixes engineering and productivity skills (grill-me, handoff, grilling, wait-what, teach, to-questionnaire, writing-for-agents live in `skills/productivity/`).
  - Advice to edit SKILL.md doesn't survive `npx skills update`; docs say put standing behaviour in CLAUDE.md/AGENTS.md.
  - Renames to know: `to-prd`→`to-spec`, `pathfinder`/`decision-mapping`→`wayfinder`, `writing-great-skills`→`writing-for-agents`; retired `ubiquitous-language`, `design-an-interface`, `qa`, `request-refactor-plan`; `resolving-merge-conflicts` archived in v1.3.0.

### ask-matt/PHASE-BOUNDARIES.md
- **Phase** = chunk of work in a session; ends when you think "ok, we're done with that". The **boundary** "is the only place this decision belongs". Mid-phase: continue or split remaining work to subagents; "Compacting mid-phase makes the agent lose the thread."
- Ordered tree, "The first **yes** wins":
  1. **Continue?** Yes if next phase needs this one as a **primary source**, or enough smart zone (~150k) remains. Grilling → implementation is the standard yes. Rule it out first.
  2. **Context irrelevant?** → `/clear`. Cheapest; old session stays resumable. Cost of a wrong clear is one-way: you lose "the **why**".
  3. **Need to hand off?** → `/handoff` only for: new harness, new directory/repo, a colleague, forking a side task mid-phase. "That list is the whole clause." Buys portability only.
  4. **Can it run AFK?** → **subagent**; automated review is the standard case.
  5. **Otherwise `/compact`**, with an instruction (`/compact we're going to QA this area`). "the **default, not the first reach**"; failure mode: fresh session "confidently wrong about a decision the summary flattened".
- Primary vs secondary table: Continue = full info, lots of noise, little room; compact/handoff = lossy, less noise, lots of room.
- "These are judgement calls"; value is asking them in order, at the boundary.

---

## 2. wayfinder

- **Frontmatter:** `description: Plan a huge chunk of work (more than one agent session can hold) as a shared map of decision tickets on your issue tracker, and resolve them one at a time until the way to the destination is clear.` · `disable-model-invocation: true`.
- **Purpose:** Multi-session *planning* for foggy, too-big efforts. Charts a **map** (one issue) of **decision tickets** (child issues) and resolves one per session until nothing is left to decide. Produces "decisions, not deliverables".
- **Key rules:**
  - **Plan, don't do.** "The pull to just do the work is usually the signal" you've hit the map's edge. Notes may override (carry execution into the map).
  - **Refer by name**, never bare `#42`; the link rides inside the name.
  - Map is an **index, not a store**: a decision lives only in its ticket; map gists + links.
  - Tracker specifics come from the tracker doc's "Wayfinding operations" section; if none provided, tell user to run setup; "If no tracker has been provided, default to the local-markdown tracker" (both said in the same paragraph).
  - Ticket body is `## Question`, "sized to one 100K token agent session". Answer is not in the body; it goes in a resolution comment. Assets are linked, not pasted.
  - Labels: map `wayfinder:map`; tickets `wayfinder:<research|prototype|grilling|task>`. Never triage labels like `ready-for-agent`.
  - **Claim** = assign to the driving dev, first write, before any work. Unassigned open = unclaimed.
  - Native blocking links preferred because they show the frontier in the tracker UI. **Frontier** = open, unblocked, unclaimed children.
- **Map body template:** `## Destination` (1–2 lines) · `## Notes` (domain; skills to consult; standing prefs) · `## Decisions so far` (one line per closed ticket: `[title](link): gist`) · `## Not yet specified` (fog) · `## Out of scope`. Open tickets are not listed (found by query).
- **Ticket types:** HITL vs AFK; a HITL ticket never has the agent answering the human's side ("a grilling agent that answers its own questions has broken this").
  - **Research** (AFK): subagent calls Skill "research"; for knowledge outside the working dir.
  - **Prototype** (HITL): Skill "prototype"; link artifact.
  - **Grilling** (HITL, default): Skill "grilling" + "domain-modeling".
  - **Task** (HITL or AFK): manual work that unblocks a decision (sign up for service, provision access, move data); answer records resulting facts.
- **Fog of war:** don't chart what you can't see. "Fog or ticket?" test: "whether you can state the question precisely now", not whether you can answer it. Don't pre-slice fog. Resolving a ticket graduates fog into tickets and removes it from Not-yet-specified.
- **Out of scope:** beyond the destination; never graduates; mis-scoped existing ticket → close it + one line in Out of scope (not in Decisions so far).
- **Workflow, Chart mode** (user gives loose idea):
  1. Name destination via grilling + domain-modeling.
  2. Breadth-first grill to map frontier. **No fog → no map needed; stop and ask user.**
  3. Create map issue (Destination, Notes, empty Decisions, fog sketched).
  4. Create specifiable tickets as children; wire blocking in a **second pass** (need real ids; placeholder `#<n>` auto-links wrong issue).
  5. Fire research subagents in parallel (fresh context, Skill "research"), findings on throwaway `research/<name>` branch, pushed, no PR, never merged; context pointer from ticket.
  6. Stop. Charting resolves nothing by hand.
- **Workflow, Work mode** (user gives map URL/number; ticket optional):
  1. Load map at low res.
  2. Pick named ticket or first frontier ticket; claim it.
  3. Resolve per its label type (body never states type); zoom other tickets on demand; call skills named in Notes; default grilling + domain-modeling.
  4. Post resolution comment, close, append context pointer to Decisions so far.
  5. Add new tickets (create-then-wire), graduate fog, rule out-of-scope, update/delete invalidated tickets.
  - "never resolve more than one ticket per session", except research tickets. Expect concurrent sessions editing the tracker.
- **Artifacts:** tracker issues + labels; `research/<name>` branches; local mode: `.scratch/<effort>/map.md`, `.scratch/<effort>/issues/NN-<slug>.md` with `Type:`, `Status: claimed|resolved`, `Blocked by: NN, NN`, `## Answer`.
- **Calls:** grilling, domain-modeling, research (subagent), prototype. Hands off to `/to-spec #<map>`. Called by: user; ask-matt routes to it; handoff can bridge in.
- **Harness:** Skill tool, subagents, `gh`/`glab`, git push.
- **Distinctive:** destination-first scoping; fog-vs-ticket sharpness test; map-as-index; claim-by-assignee for concurrent sessions; native blocking to make frontier visible; research fired at chart time in parallel; one ticket per session; the "no fog → no map" exit.
- **Weaknesses:**
  - Plan-don't-do exemption lives in Notes, which the agent writes; docs report an agent writing "this map carries execution" then building on a live server. No hard stop.
  - `task` type most often misread as a build step.
  - Waterfall trap: 27 tickets, half invalid by #13. Mitigation (docs only): bounded destination, prototype aggressively ("prototypemaxxing").
  - Prototype tickets: agent chose a UI variant itself and closed the ticket; skill doesn't say the choice is the human's clearly enough.
  - Parallel grilling tickets re-ask questions across sessions (no shared context).
  - Verbose grilling causes decision exhaustion; no fix.
  - No guidance on revising a closed decision.
  - Setup doesn't create `wayfinder:*` labels; `gh issue create --label <missing>` fails.
  - 100K ticket size vs ask-matt's ~150k smart zone: two numbers.
  - Map template comment says "Notes / Decisions-so-far / Fog body" in tracker docs but SKILL has five sections incl. Destination and Out of scope (tracker docs slightly stale).
  - Local mode `Status:` values (`claimed`/`resolved`) differ from triage's `Status:` usage.

---

## 3. to-spec

- **Frontmatter:** `description: "Turn the current conversation into a spec and publish it to the project issue tracker: no interview, just synthesis of what you've already discussed."` · `disable-model-invocation: true`.
- **Purpose:** Records decisions already made (in the thread / wayfinder map) as a spec issue so a fresh session can build from it. "Do NOT interview the user".
- **Workflow:**
  1. Explore repo if not done; use glossary vocabulary; respect ADRs.
  2. Sketch test **seams**: prefer existing, "Use the highest seam possible", "the ideal number is one". **Check seams with the user** (only interaction).
  3. Write spec from template; publish to tracker; apply `ready-for-agent` ("no need for additional triage").
- **Template:** Problem Statement · Solution · User Stories ("A LONG, numbered list", `As an <actor>, I want a <feature>, so that <benefit>`, "extremely extensive") · Implementation Decisions (modules, interfaces, tech clarifications, architecture, schema, API contracts, interactions; **no file paths or code snippets**, except trimmed prototype snippets that encode a decision, noted as from a prototype) · Testing Decisions (what makes a good test: external behaviour only; modules tested; prior art) · Out of Scope · Further Notes.
- **Artifacts:** one tracker issue (local: `.scratch/<feature-slug>/spec.md`). Reads GLOSSARY.md, ADRs.
- **Calls / called by:** calls nothing. Upstream grill-with-docs / wayfinder (`/to-spec #<map_issue>`); downstream to-tickets. User-only.
- **Harness:** tracker CLI; setup docs.
- **Distinctive:** spec as decision record ("If the spec states something you never said, that is a defect"); seams agreed here feed tdd and code-review; prototype-snippet exception; spec is disposable after ship, durable knowledge goes to GLOSSARY/ADRs; skip the spec for single-session work.
- **Weaknesses:**
  - `ready-for-agent` on the parent spec makes AFK pollers try to build the whole spec (most-reported problem). Workaround: exclude parent or remove label after to-tickets.
  - User-story-heavy template fits refactors/architecture poorly.
  - Doesn't search tracker for duplicates; doesn't cite ADRs.
  - Large spec issue truncates when to-tickets refetches; workaround: same context window.
  - No sync once implementation starts; no summary mode.
  - Process step numbering: the "Check with the user" line is unindented outside step 2 (cosmetic).

---

## 4. to-tickets

- **Frontmatter:** `description: Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker).` · `disable-model-invocation: true`.
- **Purpose:** Slice a plan/spec/thread into vertical tracer-bullet tickets with blocking edges, quiz the user, then publish.
- **Workflow:**
  1. Gather context from conversation; if given a reference, fetch full body + comments.
  2. (Optional) explore codebase; glossary vocabulary, ADRs; look for **prefactoring**: "Make the change easy, then make the easy change."
  3. Draft vertical slices: each cuts "narrow but COMPLETE path through every layer", demoable alone, fits "a single fresh context window", prefactoring first. Each gets **blocking edges**.
     - **Wide-refactor exception → expand–contract:** expand (new beside old) → migrate in batches sized by **blast radius**, each blocked by expand, CI green → contract blocked by every batch. If batches can't stay green alone, shared integration branch + final integrate-and-verify ticket.
  4. Quiz: numbered list with Title / Blocked by / What it delivers; ask granularity, edge correctness, merge/split. Iterate until approved.
  5. Publish:
     - Local: `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` blockers-first, one file per ticket, "never a single combined file".
     - Real tracker: one issue per ticket, blockers first so ids exist; native blocking where available, else "Blocked by" section; sub-issue of source issue; apply `ready-for-agent` "unless instructed otherwise".
     - "Do NOT close or modify any parent issue."
- **Templates:** Local: `# <NN>: <title>`, `**What to build:**`, `**Blocked by:**` (or "None (can start immediately)"), `**Status:** ready-for-agent`, `- [ ]` criteria. Issue: `## Parent`, `## What to build`, `## Acceptance criteria`, `## Blocked by` (omit when native). No file paths/snippets, same prototype exception.
- **Artifacts:** tracker issues / local files. NN prefix is a real id (`/implement 03`).
- **Calls / called by:** none / user. Upstream to-spec; downstream implement or implement-spec. Don't triage its output.
- **Harness:** `gh issue create --parent <n>` / `--blocked-by 12,15` (gh 2.94+).
- **Distinctive:** vertical-slice rule backed by a field post-mortem (26 horizontal tickets → ~20 runs per ticket, ~¾ rework); expand–contract for wide refactors; prefactor-first; mandatory quiz before publish; blockers-first publish order so ids exist; frontier concept.
- **Weaknesses:**
  - Over-decomposition (12 tickets for 3 lines) most reported.
  - Still produces horizontal slices sometimes; docs suggest asking "what can I demo?" or adding a "demo path" line.
  - Acceptance criteria can be vacuous (true at base, owned by another ticket, restating request); template doesn't require falsifiable criteria. Docs: name the observation that would show it false.
  - No dispatch; implement doesn't close tickets, so frontier never visibly advances unless the human closes.
  - Earlier bugs fixed (sub-issues #554, native blocking #513, root `tickets.md` race).

---

## 5. implement

- **Frontmatter:** `description: "Implement a piece of work based on a spec or set of tickets."` · `disable-model-invocation: true`.
- **Purpose:** Build already-decided work; no reopening the plan.
- **Workflow (entire SKILL.md is 6 lines):**
  1. If given a ticket ref: fetch from tracker, state its title; ask if ambiguous.
  2. Skill "tdd" "where possible, at pre-agreed seams".
  3. Typecheck regularly, single test files regularly, full suite once at end.
  4. Skill "code-review".
  5. Commit to current branch.
- **Artifacts:** commits on current branch. Doesn't touch the ticket.
- **Calls:** tdd, code-review. Called by: user only (flag means no skill can call it; implement-spec doesn't).
- **Harness:** Skill tool; git.
- **Distinctive:** extreme brevity; trust upstream; one ticket per run with `/clear` between; test cadence rule (typecheck + single file often, full suite once).
- **Weaknesses:**
  - **Order bug:** code-review diffs `<fixed-point>...HEAD` (committed only) but runs *before* commit, so it sees nothing unless an interim commit exists. Docs: unfixed on both sides.
  - Self-review bias (same context reviews its own code).
  - No completion step: doesn't close ticket, tick criteria, or act on review findings.
  - Seams: nothing in implement agrees them; relies on spec or tdd's first exchange. Silent degrade to "just write the code".
  - Commits straight to current branch; no branch creation, no PR mode.
  - Doesn't validate ticket shape (builds horizontal tickets as written).
  - "spec or tickets" wording makes the model hunt for a file when plan is only in the thread.
  - Parallel `/implement` sessions in one checkout corrupt git state (amend on wrong commit, stash loss); worktrees don't fix shared `refs/stash`.
  - Non-trivial ticket >100k tokens is normal; fix is smaller tickets.

---

## 6. implement-spec

- **Frontmatter:** `description: "Implement the result of /to-spec and /to-tickets in code."` · `disable-model-invocation: true`. (Weak description; README's is better: whole spec on one integration branch, frontier concurrency.)
- **Purpose:** Orchestrator that lands a whole spec on one **integration branch**, treating tickets as a **task graph** and running implementer subagents across the ready **frontier** concurrently.
- **Global rules:** fresh context per subagent; sparse communication via **context pointers** (spec, tickets, research notes, commits), "Don't duplicate information already available via pointers"; implementers in background for concurrency.
- **Workflow:**
  1. Read spec + tickets → task graph.
  2. (Optional) **exploration subagent** saves markdown notes in a dir **outside the repo**, readable by all later subagents.
  3. Create integration branch. If tracker closes work via PRs (or user asks), open draft PR after first merge, marked closing spec + tickets.
  4. Fresh **implementer subagent** per ticket, own worktree + branch: confirm based on integration branch (reset if not); Skill `tdd`; merge integration tip into own branch before reporting done.
  5. On completion, a **merger subagent** merges to integration branch.
  6. If frontier changed, launch more implementers.
  7. All done → Skill `code-review` on integration branch; fix all findings in one fresh implementer subagent.
  8. Draft PR → mark ready; else resolve each ticket the way the tracker closes work; report branch.
  9. Clean up worktrees.
- **Artifacts:** integration branch, per-ticket branches/worktrees, out-of-repo exploration notes, optional draft PR, ticket resolution.
- **Calls:** tdd (via implementers), code-review. Called by: user.
- **Harness:** needs background subagents + git worktrees (Claude Code Task/Agent with `isolation: worktree`); "on a harness that runs subagents one at a time, it is only a slower implement."
- **Distinctive:** task-graph/frontier scheduling; implementer merges integration tip first so landing is a fast-forward; context pointers over pasted summaries; shared exploration notes outside repo; single end-of-run review (review mid-run makes unbuilt tickets look like failures); PR only if tracker wants one (works offline).
- **Weaknesses:**
  - No stop rule after the review-fix pass; docs report a ~4-hour review/fix loop on 5 tickets.
  - Merger subagent is undefined (what it does on conflict, which checks it runs); `resolving-merge-conflicts` skill was archived.
  - No per-ticket review; no test-run policy for merges.
  - Parallel implementers collide on shared files/names (message catalogue, config registry, `blockedSince` vs `blockedOn`). Docs: add edges or fix names in exploration notes.
  - GitHub blocked-by count only drops on close (end of run), so tracker frontier is stale mid-run; orchestrator should track merges itself (not in SKILL).
  - Worktrees lack gitignored fixtures/creds → tests silently skip and report green.
  - No interactive seam agreement; name seams in spec/tickets.
  - No concurrency cap.
  - Doesn't say whether to tick acceptance criteria or append comments to tickets.
  - Docs: deterministic loops (Sandcastle, scripts, CI) beat it for true AFK.

---

## 7. triage

- **Frontmatter:** `description: Move issues and external PRs through a state machine of triage roles, categorise, verify, grill if needed, and write agent-ready briefs.` · `disable-model-invocation: true`.
- **Purpose:** Inbound-work on-ramp: process issues/external PRs you didn't create into agent briefs, needs-info questions, or recorded rejections.
- **Rules:**
  - Every tracker comment/issue must start with `> *This was generated by AI during triage.*`
  - Roles: category `bug` | `enhancement`; state `needs-triage` | `needs-info` | `ready-for-agent` | `ready-for-human` | `wontfix`. Exactly one of each; conflicting states → flag and ask.
  - Canonical names map to tracker labels via setup (`docs/agents/triage-labels.md`).
  - Transitions: unlabeled → needs-triage → {needs-info, ready-for-agent, ready-for-human, wontfix}; needs-info → needs-triage on reply. Maintainer can override; flag unusual transitions.
  - "a PR is an issue with attached code" when tracker config enables PRs as a request surface (default off). PR states read against the diff (`ready-for-human` = ready to merge). Discovery shows only *external* PRs; a named PR is always triaged.
- **Invocation:** natural language ("Show me anything that needs my attention", "Let's look at #42", "Move #42 to ready-for-agent", "What's ready for agents?").
- **Workflow, show attention:** three buckets oldest first: Unlabeled · `needs-triage` · `needs-info` with reporter activity since last notes. Counts + one-liners; tag `[PR]`/`[issue]`; maintainer picks.
- **Workflow, triage one:**
  1. Gather: full body, comments, labels, author, dates (PR diff); parse prior triage notes; explore with glossary/ADRs; **redundancy check** by domain concept (report where you looked; hit → already-implemented wontfix); **prior rejection** check against `.out-of-scope/*.md`.
  2. Recommend category + state with reasoning and codebase summary. **Wait for direction.**
  3. **Verify the claim** before grilling: reproduce bug / check out PR and run tests. Report confirmed (with code path), failed, or insufficient detail.
  4. Grill if needed: Skill "grilling" + "domain-modeling", one round at a time, update GLOSSARY/ADRs inline.
  5. Apply outcome: ready-for-agent → agent brief comment; ready-for-human → same structure + why not delegable; needs-info → triage notes template; wontfix → already implemented (point to code, **don't** write `.out-of-scope/`), rejected bug (polite close), rejected enhancement (write `.out-of-scope/`, link, close); needs-triage → label, optional comment.
- **Quick override:** trust maintainer, confirm actions, skip grilling; ask whether to write a brief when moving to ready-for-agent.
- **Needs-info template:** `## Triage Notes` / "What we've established so far" / "What we still need from you (@reporter)". Questions "specific and actionable".
- **Resume:** read prior notes, check answers, don't re-ask.
- **AGENT-BRIEF.md:** brief is "the contract"; issue body is context. Principles: durability over precision (types, signatures, config shapes; **no paths, no line numbers**); behavioural not procedural; complete, independently verifiable acceptance criteria; explicit out-of-scope. Template: `## Agent Brief` · Category · Summary · Current behavior · Desired behavior · Key interfaces · Acceptance criteria · Out of scope. Good examples for bug, enhancement, PR; one annotated bad example.
- **OUT-OF-SCOPE.md:** `.out-of-scope/<concept>.md` (kebab-case), one file per **concept** not per issue, written like a short design doc (heading, statement, `## Why this is out of scope`, `## Prior requests` list). Durable reasons only ("we're too busy" is a deferral). Match by concept, not keyword ("night theme" → `dark-mode.md`); surface: "Do you still feel the same way?" Maintainer confirms (append + close) / reconsiders (delete/update file, proceed) / disagrees (proceed). Only rejected enhancements (incl. PRs), never already-implemented. Reconsider → delete file; don't reopen old issues.
- **Artifacts:** tracker labels/comments/closures; `.out-of-scope/`; GLOSSARY.md/ADRs.
- **Calls:** grilling, domain-modeling. Feeds implement via `ready-for-agent`.
- **Harness:** `gh`/`glab` incl. `gh pr` for PRs.
- **Distinctive:** AI disclaimer; recommend-then-wait; verify before grilling; redundancy check by domain concept; `.out-of-scope/` dedup KB; durable briefs; PR-as-issue unification; three wontfix flavours.
- **Weaknesses:**
  - Five states too few: no `blocked`, `deferred`, `implemented/awaiting verification` (most-filed gap).
  - Bulk mode reads list output (bodies, no comments) as evidence; three "already fixed" issues got new briefs.
  - Shallow verify vs `/diagnosing-bugs`: neither mentions the other.
  - Docs say setup doesn't create labels (#616); setup SKILL.md now says it creates them (docs stale or fix landed).
  - Local tracker template bug: acceptance criteria duplicated (#200).
  - AGENT-BRIEF.md says "posted on a GitHub issue" (GitHub-flavoured wording in a tracker-agnostic skill).

---

## 8. code-review

- **Frontmatter:** `description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (...) and Spec (...). Runs both reviews in parallel sub-agents and reports them side by side. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to \"review since X\"."` · **model-invoked** (no flag; openai.yaml has no policy).
- **Purpose:** Two-axis review of `git diff <fixed-point>...HEAD`: **Standards** (built right?) and **Spec** (right thing?), in separate fresh sub-agents, reported side by side, never merged.
- **Workflow:**
  1. Pin fixed point (ask if missing). Capture `git diff <fp>...HEAD` (three-dot, merge-base) and `git log <fp>..HEAD --oneline`. Fail fast: `git rev-parse` resolves, diff non-empty.
  2. Spec source, in order: issue refs in commit messages (`#123`, `Closes #45`, GitLab `!67`) via tracker doc → path argument → spec file under `docs/`, `specs/`, `.scratch/` matching branch/feature → ask user; none → Spec axis skips, "no spec available".
  3. Standards sources: every file documenting how code should be written; `CODING_STANDARDS.md`/`CONTRIBUTING.md` must be included. Plus **smell baseline**: 12 Fowler smells (Mysterious Name, Duplicated Code, Feature Envy, Data Clumps, Primitive Obsession, Repeated Switches, Shotgun Surgery, Divergent Change, Speculative Generality, Message Chains, Middle Man, Refused Bequest), each "what it is → how to fix". "The repo overrides." Smells are "Always a judgement call" ("possible Feature Envy"). Skip what tooling enforces.
  4. Spawn both in parallel, foreground. Standards prompt: diff cmd + commits, standards file list, baseline pasted in full; report violations citing file + rule, smells with quoted hunk, hard vs judgement, <400 words. Spec prompt: diff + commits, spec; report missing/partial, scope creep, wrong implementation, quote spec line, <400 words.
  5. Aggregate under `## Standards` and `## Spec`, verbatim/light clean; "Do **not** merge or rerank"; one-line summary: count per axis + worst per axis; no cross-axis winner.
- **Artifacts:** reads diff, standards docs, spec; writes nothing.
- **Calls / called by:** spawns 2 sub-agents. Called by implement, implement-spec; tuned by retro (which proposes `CODING_STANDARDS.md` rules).
- **Harness:** parallel sub-agents (Task/Agent tool); git; tracker CLI.
- **Distinctive:** axis separation to stop one masking the other; citation required per finding (makes findings checkable); repo-overrides baseline with fixes attached; fail-fast before fan-out.
- **Weaknesses:**
  - Name collides with Claude Code's built-in `/code-review` (bug hunter); plugin prefix vs shadowing depends on install.
  - Sub-agents can re-invoke `/code-review` recursively (>50 agents reported). Fork fix: add "Do not invoke `/code-review` or spawn additional agents" to both briefs. Not shipped.
  - Excludes uncommitted work (bites implement's ordering).
  - No re-verification of sub-agent claims; no convergence ("it never will" come back clean).
  - No bug-hunting/correctness axis (nulls, races) by design.
  - Doesn't define what to do with findings (implement ignores them).

---

## 9. pr

- **Frontmatter:** `description: "Use when writing a PR body."` · model-invoked · `metadata.credits` → Dex Horthy / Humanlayer `show-me` skill. `CREDITS.md`: Summary visuals copied "almost word for word", not a dependency.
- **Purpose:** Format reference for PR bodies, not a workflow (doesn't push/open PRs).
- **Template:** `## Summary` (diagram, diff-sketch, or tree) · `## Evidence` (Before/After) · `## Merge Danger` (`**Door:**` one-way/two-way, optional description, `**Blast Radius:**` one word, optional ramifications).
- **Rules:** "Skip all preambles and keep prose brief"; use GLOSSARY.md domain language. Summary: "Pick the smallest view that makes the key point clear": pseudocode, call tree, component tree (with paths/module boundaries), shallow file tree, Mermaid, shaped `diff` (component, file-layout, call-tree, state), or full block when mostly new. Place each visual next to its text; usually one, rarely all. Evidence: screenshots "S-tier", execution output "A-tier"; show exact failing→passing test as pseudocode. Door: two-way = cheap rollback; destructive/hard-to-reverse = one-way. Blast radius: layout shift, consumer breakage, mobile responsiveness etc.
- **Artifacts:** PR body text.
- **Calls / called by:** none / any time agent writes a PR body; implement-spec's draft PR.
- **Harness:** none specific; Mermaid renders on GitHub/GitLab only.
- **Distinctive:** door + blast-radius call turns "safe to merge?" into a disputable claim and tells reviewers where to slow down; visual-first summary; evidence tiers.
- **Weaknesses:** agent grades its own door call (suspect "two-way, small"); ignores repo `.github/pull_request_template.md`; no PR opening, no review-comment triage, no body refresh; no AI disclosure line; "Blast Radius: one-word" is thin; docs-only advice to list repo-specific one-way changes.

---

## 10. retro

- **Frontmatter:** `description: "Conduct a retrospective on a coding session."` · `disable-model-invocation: true`.
- **Purpose:** After a session, propose changes to the agent's **environment** (not the code), most severe first. Proposes only.
- **Workflow:**
  1. Skill `writing-for-agents` (style guide).
  2. Read primary sources for the named session (may search local session logs); default current session.
  3. Find candidates in categories:
     - **Navigation** → navigation pointer (when finding info took long).
     - **Automated checks**: read repo's own check command/CI first so an unwired/broken check is the finding; no guardrail (no pre-commit + no CI lint/typecheck/test) "is itself a finding".
     - **Coding standards**: classify **mechanical** (banned API, import shape, file location) → deterministic check ("Default to building the check over writing the rule"); **judgement calls** → `CODING_STANDARDS.md` (when reviewer missed it).
     - **Global AGENTS.md**: move steering to standards/checks (when large, repo or user-global).
     - **Tool economy**: expensive tool calls / token-heavy CLIs/MCPs.
     - **No-ops**: steering lines that don't change behaviour.
     - **Information access**: tee dev server logs, read-only third-party access.
  4. Present by severity.
- **Reference:** implementation agent has most **context pressure**; reviewer has least, so reviewer enforces standards. Files: `CLAUDE.md`/`AGENTS.md` "used incredibly sparingly", mostly navigation pointers; `CODING_STANDARDS.md` read at review, add pointers past 1,000 lines; docs as pointed-at references; skills for docs or user commands.
- **Artifacts:** proposals; possibly later lint rules, hooks, CI jobs, `CODING_STANDARDS.md`, steering edits.
- **Calls / called by:** writing-for-agents / user (after implement, diagnosing-bugs).
- **Harness:** access to local session logs (Claude Code transcripts); Skill tool.
- **Distinctive:** environment-not-code; mechanical→check, judgement→reviewer standard; standards belong to the reviewer because of context pressure; existing-but-unwired check is the finding; no-guardrail is a finding.
- **Weaknesses:** can invent generic advice to fill categories; over-weights the one session; never audits/prunes previously added checks; severity ordering is a rough draft; no dry-run; `CODING_STANDARDS.md` isn't shipped (created on first accepted rule).

---

## 11. setup-matt-pocock-skills

- **Frontmatter:** `description: "Configure this repo for the engineering skills: set up its issue tracker, triage label vocabulary, and domain doc layout. Run once before first use of the other engineering skills."` · `disable-model-invocation: true`.
- **Purpose:** Run-once, prompt-driven per-repo config so the skills stay identical across repos and read `docs/agents/*.md` at run time.
- **Workflow:**
  1. **Explore:** `git remote -v`, `.git/config`; root `AGENTS.md`/`CLAUDE.md` and existing `## Agent skills`; `GLOSSARY.md`/`GLOSSARY-MAP.md` and legacy `CONTEXT.md`/`CONTEXT-MAP.md` (offer `git mv`); `docs/adr/`, `src/*/docs/adr/`; `docs/agents/`; `.scratch/`; is `triage` installed; monorepo signals.
  2. **Present & ask**, one section at a time, recommended answer first, skip settled sections:
     - A. Issue tracker: GitHub (default if remote), GitLab, Local markdown (`.scratch/<feature>/`), Other (one-paragraph prose). PRs-as-request-surface flag defaults **off**, "don't raise it". GitHub/GitLab need reachable repo: wire remote, done when `gh repo view`/`glab repo view` works.
     - B. Triage labels (only if triage installed): one question, keep defaults? Overrides only on no.
     - C. Domain docs: single-context default, written without asking; multi-context (`GLOSSARY-MAP.md`) only with monorepo signals.
  3. **Confirm:** show drafts of `## Agent skills` block and `docs/agents/{issue-tracker,domain,triage-labels}.md`; user edits.
  4. **Write:** edit `CLAUDE.md` if present, else `AGENTS.md`, else ask; never create the other; update existing block in place. Block has `### Issue tracker` / `### Triage labels` / `### Domain docs` one-liners + pointers. Create missing labels on GitHub/GitLab when B ran. Write docs from seed templates; "Other" from scratch.
  5. **Done:** report readers; edit `docs/agents/*.md` directly later.
- **Seed templates:**
  - `issue-tracker-github.md`: `gh` commands for create/read/list (with comments via `--jq`), sub-issues (`--parent`, `--add-sub-issue`, REST fallback with database id), native blocking (`--blocked-by`, `--add-blocked-by`, REST fallback; db id not `#number`), count open blockers (`issue_dependencies_summary.blocked_by`), comment, labels, close (comment first; `gh issue close --comment` on closed issue silently drops comment). Never file into `mattpocock/skills`; check `gh repo view --json nameWithOwner` before first create (forks default to upstream). PR triage section (flag, external-PR list via `author_association`, `#42` resolve PR then issue). "publish" = create issue; "fetch ticket" = read issue. Wayfinding ops: map label, sub-issue children, frontier query, claim `--add-assignee @me`, resolve comment → close → context pointer.
  - `issue-tracker-gitlab.md`: `glab` equivalents ("notes", `--description`), close needs note first, MRs, MR triage flag, separate numbering. Wayfinding: map issue (or epic), children via `Part of #<map>` + `--linked-issues`, native blocking via `/blocked_by` quick action (Premium/Ultimate; free tier → body line), frontier via `glab api .../links`.
  - `issue-tracker-local.md`: `.scratch/<feature-slug>/`, `spec.md`, `issues/<NN>-<slug>.md`, `Status:` line, `## Comments` appended at bottom. Wayfinding: `.scratch/<effort>/map.md`, `issues/NN-<slug>.md` with `Type:`, `Status: claimed|resolved`, `Blocked by:`, `## Answer`.
  - `triage-labels.md`: canonical → tracker label table.
  - `domain.md`: read `GLOSSARY.md` (or `GLOSSARY-MAP.md` → per-context) and relevant ADRs before exploring; if absent "**proceed silently**", `/domain-modeling` creates them lazily; use glossary terms, missing term = invented language or real gap; flag ADR conflicts explicitly ("_Contradicts ADR-0007 ..., but worth reopening because…_").
- **Calls / called by:** none / referenced by every tracker skill ("tell the user to run `/setup-matt-pocock-skills`").
- **Harness:** `gh` ≥2.94 for native sub-issue/blocking flags; `glab`; Claude Code vs Codex instruction files.
- **Distinctive:** config-as-markdown indirection (skills say "publish to the issue tracker", tracker doc translates); "Other" tracker as prose; recommended-answer-first, skip-settled questions; lazy domain docs.
- **Weaknesses:**
  - Picks `CLAUDE.md` by existence, not by running harness (Codex users get block in a file Codex ignores).
  - Docs say it doesn't create triage labels (#616) but SKILL.md step 4 now does: docs stale. Neither creates `wayfinder:*` labels.
  - No user-level/global config mode.
  - Re-run guidance conflicts (docs: after updates, yes; skill: only to switch trackers).
  - Templates say "Use a heredoc for multi-line bodies" (conflicts with this user's no-heredoc hook; prefer `--body-file`).
  - "LLM configuring its own skills" critique.

---

## Pipeline

```
setup-matt-pocock-skills (once per repo)
        │
idea ──► grill-with-docs ──(prototype detour: handoff → prototype → handoff back)
        │
        ├─ fits one session ──► implement (same window) ──► [tdd inside] ──► code-review ──► commit
        │
        └─ multi-session ──► to-spec ──► to-tickets ──► implement ×N (clear between)
                                                   └──► implement-spec (parallel, integration branch)
                                                              │
                                                       code-review (once) ──► pr (body) ──► retro

On-ramps:
  inbound issues/PRs ──► triage ──► ready-for-agent brief ──► implement
  broken thing ──► diagnosing-bugs ──► retro (──► improve-codebase-architecture if no seam)
  huge foggy effort ──► wayfinder (chart, then one ticket/session) ──► to-spec #<map> ──► to-tickets ──► implement
Codebase health: improve-codebase-architecture ──► idea ──► grill-with-docs
```

Phase hand-off contracts:
- **grill → to-spec:** to-spec must not interview; only seams are checked with the user. Keep grill → spec → tickets in "one unbroken context window" (also avoids spec-truncation on refetch).
- **to-spec → to-tickets:** spec is decision record and stays; tickets are disposable slices sized to one fresh window. Skip the spec on single-session work.
- **to-tickets → implement:** quiz approval before publish; tickets `ready-for-agent`; never triage them. Frontier = tickets whose blockers are done. Human dispatches and closes tickets (implement doesn't).
- **implement:** fresh context per ticket; tdd at pre-agreed seams; typecheck + single files often, full suite once; code-review; commit to current branch.
- **implement-spec:** orchestrator; implementers in worktrees; merger subagent; one review at end; draft PR only if tracker closes via PRs.
- **wayfinder → to-spec:** "it hands off, it doesn't build". Straight to implement only if the effort turned out small.
- **triage ↔ main flow:** meet at `ready-for-agent`.
- **retro:** run in the session it reviews before clearing; else point at log.

### Phase-boundary rules (PHASE-BOUNDARIES.md)
Decide only **at** a boundary; mid-phase continue or split into subagents. Ordered tree, first yes wins:
1. **Continue** if next phase needs this one as primary source or smart zone (~150k) remains. Rule out first.
2. **`/clear`** if context is irrelevant to what's next (cheapest; wrong clear loses the why).
3. **`/handoff`** only for new harness / new dir / colleague / mid-phase side-task fork.
4. **Subagent** if AFK-able (e.g. automated review).
5. **`/compact`** otherwise, with a steering instruction. Default, not first reach.
Every move except Continue turns a primary source into a lossy secondary one.

Concrete applications in ask-matt: grilling → implementation = Continue; between `/implement` tickets = `/clear`; prototype detour = `/handoff` (new directory); review = subagent; near smart-zone limit before `/to-tickets` = `/compact` at nearest boundary.

---

## Shared vocabulary & conventions

**Terms (often linked to aihero.dev AI coding dictionary):**
- **Flow / main flow / on-ramp / standalone / vocabulary layer:** ask-matt's routing taxonomy.
- **Phase / phase boundary / smart zone (~150k) / primary vs secondary source / context pointer.**
- **HITL / AFK:** human-in-the-loop vs away-from-keyboard; drives wayfinder ticket types, triage `ready-for-agent` vs `ready-for-human`, subagent choice.
- **Spec:** decision record, one tracker issue. **Ticket:** tracer-bullet vertical slice, one fresh context window. **Decision ticket:** wayfinder question ticket (not implementation).
- **Tracer bullet / vertical slice / horizontal slice; prefactoring; wide refactor; expand–contract; blast radius.**
- **Blocking edges / frontier / task graph / integration branch / claim.**
- **Seam:** public boundary where tests observe behaviour; pre-agreed, highest possible, ideally one (from codebase-design / tdd).
- **Destination / map / fog of war / Not yet specified / Out of scope / Decisions so far** (wayfinder).
- **Agent brief** (contract), **triage roles** (category + state), **`.out-of-scope/`** concept KB.
- **Standards axis / Spec axis / smell baseline** (code-review). **One-way / two-way door, blast radius** (pr).
- **Environment, navigation pointer, guardrail, mechanical vs judgement call, context pressure, no-op, reviewer agent** (retro).

**Files and paths:**
- `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md`, pointed at from an `## Agent skills` block in `CLAUDE.md` or `AGENTS.md`. Every tracker skill opens with "should have been provided to you. If not, tell the user to run `/setup-matt-pocock-skills`."
- `GLOSSARY.md` (or `GLOSSARY-MAP.md` multi-context; legacy `CONTEXT.md`), `docs/adr/NNNN-*.md`, `src/<ctx>/docs/adr/`. Read before exploring; absent → proceed silently; created lazily by domain-modeling. Use glossary terms in titles, specs, tickets, PR bodies; flag ADR conflicts.
- `.scratch/<feature-slug>/spec.md`, `.scratch/<feature-slug>/issues/<NN>-<slug>.md` (Status line, `## Comments` at bottom); `.scratch/<effort>/map.md` for wayfinder.
- `.out-of-scope/<concept>.md`.
- `CODING_STANDARDS.md` / `CONTRIBUTING.md` (read by code-review Standards axis; created by retro proposals).
- Branches: `research/<name>` (never merged), `prototype/<name>` (kept as primary source, per ask-matt), integration branch + per-ticket worktree branches.

**Content rules repeated across skills:**
- No file paths, line numbers, or code snippets in specs/tickets/briefs (they go stale); exception: trimmed prototype snippets that encode a decision, labelled as such.
- Describe behaviour and interfaces, not procedure.
- Acceptance criteria as `- [ ]` checkboxes, independently verifiable.
- Labels: canonical triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`) + `bug`/`enhancement`; wayfinder's `wayfinder:map` / `wayfinder:<type>` are separate and never mixed with triage labels.
- Skills invoke each other by "Call the Skill tool with "<name>"" (Claude Code phrasing); grilling + domain-modeling are always called as a pair.
- Subagents start with a fresh context window; communicate via context pointers.
- Standing user preferences go in `CLAUDE.md`/`AGENTS.md`, not edited SKILL.md (updates overwrite).

**Cross-cutting gaps to resolve in a merge:**
1. Nobody closes tickets / ticks criteria / records outcomes after implement (frontier stalls).
2. implement reviews before committing, but code-review only sees committed diffs.
3. code-review has no recursion guard.
4. implement-spec lacks: stop rule after review-fix, merger conflict policy, concurrency cap, per-ticket review, mid-run frontier tracking independent of tracker.
5. `ready-for-agent` on the parent spec misleads AFK pollers.
6. Docs vs SKILL.md drift (label creation, re-run guidance, wayfinder tracker-doc section names).
7. Claude-Code-only assumptions (Skill tool, `/clear`, `/compact`, background subagents + worktrees, session logs); Codex parity only via `openai.yaml`.
8. Two context-budget numbers (100K wayfinder ticket vs ~150k smart zone).
