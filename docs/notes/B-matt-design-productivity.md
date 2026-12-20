# B — Matt Pocock: design, debugging, testing and productivity skills

Source: `github.com/mattpocock/skills/skills/engineering/{tdd,diagnosing-bugs,prototype,research,codebase-design,improve-codebase-architecture,domain-modeling,grill-with-docs,wizard}`, `skills/productivity/*` (plus README), and matching `docs/engineering/*.md` and `docs/productivity/*.md`. All files read in full.

## Packaging conventions common to every skill

- Each skill folder holds `SKILL.md` plus optional sibling reference files in CAPS (`DEEPENING.md`, `ADR-FORMAT.md`, `LOGIC.md`), and `agents/openai.yaml` with Codex metadata: `interface.display_name`, `interface.short_description`, and for user-invoked skills `policy.allow_implicit_invocation: false`.
- Claude Code frontmatter: `name`, `description`, optional `disable-model-invocation: true` (user-invoked) and `argument-hint`.
- **Model-invoked** in this slice: tdd, diagnosing-bugs, prototype, research, codebase-design, domain-modeling, wizard, grilling, writing-for-agents. Their descriptions carry trigger branches ("Use when ...").
- **User-invoked** (`disable-model-invocation: true`): improve-codebase-architecture, grill-with-docs, grill-me, handoff, teach, to-questionnaire, wait-what. Their descriptions are one-line human summaries without triggers. That follows the rule in `SKILL-MECHANICS.md`.
- Cross-skill calls are written as "Call the Skill tool with "X"". That is Claude Code's Skill tool. The docs admit the named skill often fails to load.
- Docs pages (`docs/**`) all use the same structure: What it does / When to reach for it (with a routing table) / Prerequisites / concept sections / Common questions (citing GitHub issues) / It's working if / Where it fits. They link to an aihero.dev "AI coding dictionary". Several docs lag behind the current SKILL.md (see the per-skill weaknesses).
- Main build chain, from the docs: `grill-with-docs → to-spec → to-tickets → implement → code-review → retro`. `ask-matt` is the router over the whole set. `wayfinder` handles multi-session efforts and dispatches `prototype`/`research`/`grilling`.

---

## 1. Skills

### tdd (engineering)

- **Frontmatter:** `description: Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", or wants integration tests.` Model-invoked.
- **Purpose:** A reference for the red→green loop that makes the loop produce tests worth keeping. It is "a **reference**, not a driver". Something else (the user or `implement`) runs the session.
- **Workflow:**
  1. Read `GLOSSARY.md` so test names match the domain language. Respect the ADRs in the area.
  2. **Agree the seams first.** "No test is written at an unconfirmed seam." Ask "What's the public interface, and which seams should we test?" Give each proposed seam a one-line note on what it catches and what it misses.
  3. If the shape of the interface is in question, call the `codebase-design` skill for vocabulary ("a reference to consult, not a session to run").
  4. Loop: red before green, one seam / one test / one minimal implementation per cycle (vertical slice, "tracer bullet").
  5. Refactoring is **not** part of the loop. It belongs to `code-review`.
- **Artifacts:** reads `GLOSSARY.md` and ADRs. Writes tests only. Sibling refs: `tests.md` (good/bad examples), `mocking.md`.
- **Calls:** `codebase-design`. Points to `code-review`. **Called by:** `implement` (per ticket). `to-spec` agrees the seams upstream, and `code-review` checks that only the agreed seams were used.
- **Harness:** Skill tool. Nothing else.
- **Distinctive ideas:**
  - The **pre-agreed seam** gate. The user confirms the test boundaries before any test exists.
  - Three named anti-patterns: **implementation-coupled** ("breaks when you refactor but behavior hasn't changed"), **tautological** ("passes by construction"; expected values must come from "an independent source of truth"), **horizontal slicing** (bulk tests "verify _imagined_ behavior").
  - Mock only at **system boundaries** (external APIs, time/randomness, sometimes DB/FS). Never mock "anything you control".
  - Design for mockability: dependency injection, and **SDK-style interfaces over generic fetchers** (one function per endpoint, so no conditional logic in mocks).
  - Test names read as capabilities ("user can checkout with valid cart"). One logical assertion per test.
  - The refactor step was dropped deliberately (June 2026): agents almost never did it, and review works better as a separate session.
- **Weaknesses:**
  - The description still says "red-green-refactor" after refactor was removed (issue #589, kept as a trigger phrase).
  - Nothing decides *whether* a change deserves TDD. Config, glue and CRUD lead to tautological tests (issue #746, open).
  - Doc says seam choice lists labels with no trade-offs (#607). The current SKILL.md has added "what it catches and what it misses", so the doc lags.
  - Agents still write the implementation first. The doc accepts non-compliance and does not add stricter wording.
  - Nothing stops browser/e2e tests being written first, though they are too slow for red-green.
  - No awareness of sibling tickets (#129).

### diagnosing-bugs (engineering)

- **Frontmatter:** `description: Diagnosis loop for hard bugs and performance regressions. Use when the user says "diagnose"/"debug this", or reports something broken/throwing/failing/slow.` Model-invoked. Renamed from `/diagnose` in v1.0.0.
- **Purpose:** A gated six-phase discipline. The core rule is to build a **tight, red-capable feedback loop** before forming any theory.
- **Workflow:**
  0. Read `GLOSSARY.md` and the ADRs. **Redact** every secret as `<REDACTED>`. Build loops against env vars, and quote only the signal lines of captured artifacts.
  1. **Build a feedback loop.** "This is the skill." Ten loop types in rough order of preference: failing test → curl/HTTP script → CLI plus snapshot diff → headless browser → replayed captured trace → throwaway harness → property/fuzz → bisection harness (`git bisect run`) → differential (old vs new) → HITL bash script (last resort, `scripts/hitl-loop.template.sh`). **Tighten** it: faster, sharper signal, more deterministic. For non-deterministic bugs, aim for a "higher reproduction rate" ("50%-flake is debuggable; 1% is not"). If no loop is possible: stop, list what you tried, and ask for env access, a redacted artifact, or permission to instrument production. **Completion criterion:** one command, already run once with its output shown, that is red-capable (asserts "the user's exact symptom"), deterministic, fast, and agent-runnable. "No red-capable command, no Phase 2."
  2. **Reproduce + minimise.** Confirm it is the user's failure, not a nearby one ("Wrong bug = wrong fix"). Shrink until "every remaining element is load-bearing".
  3. **Hypothesise.** 3–5 ranked, falsifiable hypotheses in the form "If <X> is the cause, then <changing Y> will make the bug disappear". A hypothesis without a prediction "is a vibe". Show the ranked list to the user, and proceed without waiting if they are AFK.
  4. **Instrument.** Each probe maps to a prediction, one variable at a time. Prefer debugger/REPL, then targeted logs at boundaries, never "log everything and grep". Tag logs `[DEBUG-a4f2]` ("Untagged logs survive; tagged logs die"). Perf branch: baseline measurement first, then bisect.
  5. **Fix + regression test.** Write the test before the fix, but only at a **correct seam** (one that reproduces the real bug pattern at the call site). "If no correct seam exists, that itself is the finding." If you forced the red by mutating code, diff against a pristine copy. Re-run the original Phase 1 loop.
  6. **Cleanup checklist:** repro gone, regression test passes or the missing seam is documented, `[DEBUG-` grep is empty, prototypes deleted, and the correct hypothesis is stated in the commit/PR.
- **Artifacts:** `scripts/hitl-loop.template.sh`, with `step "<instruction>"` and `capture VAR "<question>"`, printing `KEY=VALUE` at the end for the agent to parse. Do not capture secrets with it, because `capture` echoes them. Commit/PR message carries the root cause.
- **Calls:** none directly. **Hands off** (per doc) to `improve-codebase-architecture` when there is no seam, and to `retro` after. `triage` runs a shallow version of Phases 1–2 first, and the two skills don't reference each other.
- **Harness:** the agent runs shell commands. HITL assumes bash and a human at a terminal.
- **Distinctive ideas:** the loop as product. Leading words **tight** and **red**. Hard gates between phases. Ranking before testing, with a cheap human checkpoint. Tagged debug logs. "Missing seam is a finding". Pristine-copy diff to prove a forced red.
- **Weaknesses:**
  - Over-fires on quick questions, especially on GPT models (#578). There is no lighter mode.
  - No human gate between root cause and fix (#124).
  - Doc says redaction is unimplemented (#674), but SKILL.md now has a Redact section, so the doc lags.
  - Snyk flags the shipped `.sh` (false positive).
  - Not for proactive perf audits.

### prototype (engineering)

- **Frontmatter:** `description: Build a throwaway prototype to answer a design question. Use when the user wants to sanity-check whether a state model or logic feels right, or explore what a UI should look like.` Model-invoked.
- **Purpose:** "Throwaway code that answers a question. The question decides the shape." Two branches with very different artifacts.
- **Workflow (SKILL.md):** pick the branch (logic vs UI) from the prompt or surrounding code, or ask. If it is ambiguous and the user is away, default by code type (backend module → logic, page/component → UI) and state the assumption at the top. Six shared rules: throwaway and clearly marked, kept near where it will be used, following the project's routing convention · trivial to run (one command, or a double-clicked HTML file) · no persistence by default (scratch DB named "PROTOTYPE, wipe me") · skip the polish (no tests, minimal error handling, no abstractions) · surface the full state after every action · **capture when done**.
- **LOGIC.md branch:** (1) state the question in a visible intro on the page. (2) Isolate the logic as a **pure, portable module** in one `<script>` block: a reducer `(state, action) => state`, a state machine, pure functions, or a class. No DOM, so it can be lifted. (3) One self-contained HTML file, no framework, bundler or server, written for a **non-developer** in domain language. Layout: title + question → readable current-state panel (not a JSON dump, highlight what changed) → free-play buttons → **guided walkthroughs** as tabs (scenario description plus ordered real buttons, each reset to a known initial state). Cover the happy path, a tricky edge case, and an illegal attempt. Restrained styling, one accent colour, no animation. (4) Hand it over. The "wait, that shouldn't be possible" moments are "bugs in the _idea_". (5) Capture.
- **UI.md branch:** several **radically different** variants (default 3, max 5) on one route, switched by `?variant=` plus a floating bottom bar. **Sub-shape A** (strongly preferred): variants on an existing page with real data, auth and density ("an empty route hides design problems"). **Sub-shape B** (last resort): a throwaway route `/prototype/<name>`. Variants must differ structurally ("Three slightly-tweaked card grids... it's wallpaper"). Exported names `VariantA`... Switcher: ←/→ arrows that wrap, label `B (Sidebar layout)`, URL updated through the framework router, keyboard arrows ignored inside inputs, visually distinct, hidden when `NODE_ENV === 'production'`, kept in a shared component. Feedback looks like "header from B with the sidebar from C". Capture: fold the winner in and rewrite it properly; the other variants go to the throwaway branch.
- **Artifacts:** an HTML file or variant components plus a switcher. **Capture convention:** the validated decision goes into main. The prototype itself is a **primary source** committed to a throwaway branch (`prototype/<name>` per the docs), never merged, with a context pointer from the implementation issue. The answer (verdict plus question) goes in the issue or a commit.
- **Calls:** none. **Called by:** `wayfinder` (prototype decision tickets). Grilling sessions route "ungrillable" questions here. The doc suggests `handoff` to run it in its own session.
- **Harness:** none special. Opens a file or URL.
- **Distinctive ideas:** the question first. Logic demos for non-developers. Pure liftable core with a throwaway shell. Walkthrough tabs. Variants embedded in the real page. Prototype kept on a branch as evidence rather than deleted (this changed from the earlier "delete it" stance).
- **Weaknesses:**
  - The generic name makes agents recommend `/prototype` when they should `/implement`.
  - No rule caps prototype size ("whole-app prototype" drift).
  - The branch name `prototype/<name>` is only in the docs, not in SKILL.md.
  - Uses a "Don't..." anti-pattern list, which the negation rule in writing-for-agents discourages.

### research (engineering)

- **Frontmatter:** `description: Investigate a question against high-trust primary sources and capture the findings as a Markdown file in the repo. Use when the user wants a topic researched, docs or API facts gathered, or reading legwork delegated to a background agent.` Model-invoked. Body is 12 lines.
- **Purpose:** Delegate reading legwork to a **background agent** with a fresh context. It produces one cited Markdown file.
- **Workflow:** spin up a background agent. Its job: (1) investigate against **primary sources** (official docs, source code, specs, first-party APIs) and "follow every claim back to the source that owns it". (2) Write the findings to one Markdown file, citing each claim. (3) Save it where the repo keeps notes, or somewhere sensible, and say where.
- **Artifacts:** one `.md` per run, location from repo convention.
- **Calls:** a background subagent. **Called by:** `wayfinder` (one `/research` subagent per research ticket, in parallel, each on a throwaway `research/<name>` branch, unreleased). Feeds grilling and to-spec by hand.
- **Harness:** a background agent tool (Claude Code `Agent` with background mode).
- **Distinctive ideas:** the primary-source rule. A file rather than a chat answer. Research as "legwork you delegate, not thinking you outsource". The doc separates research (short-lived facts) from ADRs (kept decisions).
- **Weaknesses:**
  - **Nesting bug** (#530): the spawned general-purpose agent reads the same instructions and spawns another (one task cost about 450k tokens). The reverse failure: a global "don't re-delegate" rule makes it decline silently.
  - No trust gate or allowlist. The model decides what counts as high-trust.
  - No stopping criterion and no scope guidance.
  - Nothing re-reads past files ("a write-once dead file is just a fancy search").
  - "Save in the repo" conflicts with the doc's community view that research files shouldn't be committed.
  - Deleting a wayfinder research branch breaks the context pointers to it.

### codebase-design (engineering)

- **Frontmatter:** `description: Shared vocabulary for designing deep modules. Use when the user wants to design or improve a module's interface, find deepening opportunities, decide where a seam goes, make code more testable or AI-navigable, or when another skill needs the deep-module vocabulary.` Model-invoked. Replaced `design-an-interface`, and absorbed the deep-module notes that used to live in tdd.
- **Purpose:** The shared architecture vocabulary and principles. A **reference**, not a process: "Use these terms exactly".
- **Content (no workflow in SKILL.md):**
  - **Glossary**, with each term's `_Avoid_` list:
    - **Module**: anything with interface plus implementation, scale-agnostic. Avoid unit, component, service.
    - **Interface**: everything a caller must know: types plus invariants, ordering, error modes, config, performance. Avoid API, signature.
    - **Implementation**, as distinct from **Adapter**: a role ("what slot it fills"), not substance.
    - **Depth**: "leverage at the interface". Deep vs shallow.
    - **Seam** (Feathers): "a place where you can alter behaviour without editing in that place". Its placement is its own decision. Avoid boundary.
    - **Leverage**: what callers get.
    - **Locality**: what maintainers get ("Fix once, fixed everywhere").
  - ASCII deep vs shallow diagrams. Three interface questions: fewer methods? simpler params? hide more?
  - **Principles:** depth is a property of the interface, not the implementation (internal seams are allowed) · **the deletion test** ("If complexity vanishes, it was a pass-through") · **the interface is the test surface** · "One adapter means a hypothetical seam. Two adapters means a real one."
  - **Testability:** accept dependencies rather than create them; return results rather than produce side effects; keep the surface small.
  - **Relationships** section and **Rejected framings**: Ousterhout's line-ratio depth ("rewards padding"), "interface" as the TS keyword, "boundary" (DDD collision).
- **DEEPENING.md:** four dependency categories decide the testing strategy:
  1. In-process: merge and test directly.
  2. Local-substitutable: PGLite or in-memory FS stand-in. The seam stays internal.
  3. Remote but owned: a **port** plus an HTTP/gRPC adapter for production and an in-memory adapter for tests.
  4. True external: an injected port with a mock adapter.

  Seam discipline: two adapters minimum; don't expose internal seams. Testing: **"replace, don't layer"**. Delete the old shallow-module unit tests once interface tests exist.
- **DESIGN-IT-TWICE.md** (Ousterhout):
  1. Write a user-facing problem-space framing (constraints, dependency categories, an illustrative sketch) and show it while the subagents run.
  2. Spawn 3+ parallel subagents with fresh contexts and separate technical briefs. Each gets a different constraint: minimise to 1–3 entry points / maximise flexibility / optimise for the common caller / ports and adapters. Include both the codebase-design and GLOSSARY vocabulary.
  3. Each returns interface, usage example, what is hidden, dependency strategy, and trade-offs.
  4. Present the designs one after another, compare them on **depth, locality, seam placement**, and give an opinionated recommendation or hybrid ("not a menu").
- **Calls:** none. **Called by:** tdd, improve-codebase-architecture (also for design-it-twice). Paired with domain-modeling.
- **Harness:** parallel subagents (design-it-twice).
- **Distinctive ideas:** depth defined as leverage. Seam versus adapter as location versus role. The deletion test. The two-adapter rule. Dependency categories mapped to test strategy. "Replace, don't layer". Banned synonyms.
- **Weaknesses:**
  - A model-invoked reference with no stopping rule. Agents treat it as a driver and burn tokens on design-it-twice (#449).
  - No guidance on *enforcing* deep modules in TypeScript (dependency-cruiser, packages, Effect; #458).
  - Doc says design-it-twice names "the Agent tool" (#564), but the current file is harness-neutral, so the doc lags.
  - Duplication: the two-adapter and internal-seam rules appear in both SKILL.md and DEEPENING.md.
  - Proposed extensions (connascence, module secrets) are unmerged.

### improve-codebase-architecture (engineering)

- **Frontmatter:** `description: Scan a codebase for deepening opportunities, present them as a visual HTML report, then grill through whichever one you pick.` `disable-model-invocation: true`. openai.yaml sets `allow_implicit_invocation: false`.
- **Purpose:** A periodic survey that finds shallow→deep **deepening opportunities**, aiming at "testability and AI-navigability". It never changes code.
- **Workflow:**
  1. **Explore.** "Scope before you scan: YAGNI." Use the user's direction if given. Otherwise walk `git log --oneline` to find **hot spots**, widening if changes are scattered. Read `GLOSSARY.md` and ADRs. Spawn a fresh-context subagent to explore "organically" and note friction: bouncing between small modules, shallow modules, pure functions extracted for testability whose bugs hide in the calls (no locality), leaking seams, untested code. Apply the deletion test.
  2. **HTML report.** Write `<tmpdir>/architecture-review-<timestamp>.html` (`$TMPDIR` → `/tmp` → `%TEMP%`), open it (`xdg-open`/`open`/`start`), give the absolute path. One card per candidate: Files, Problem, Solution, Benefits (locality/leverage/tests), Before/After diagram, strength badge (`Strong`/`Worth exploring`/`Speculative`). End with a **Top recommendation**. Use GLOSSARY domain nouns ("the Order intake module", not "FooBarHandler"). Surface ADR conflicts only when the friction warrants reopening, with the warning "contradicts ADR-0007, but worth reopening because…". "Do NOT propose interfaces yet." Ask "Which of these would you like to explore?"
  3. **Grilling loop** on the chosen candidate through the `grilling` skill. Side effects run inline through `domain-modeling`: add or sharpen GLOSSARY terms (create the file lazily). If the user rejects a candidate for a load-bearing reason, offer an ADR ("so future architecture reviews don't re-suggest it"). Use `codebase-design` design-it-twice for alternative interfaces.
- **HTML-REPORT.md:**
  - Scaffold: Tailwind CDN and Mermaid 11 ESM (`securityLevel: "loose"`). Legend: solid box = module, dashed = seam, red arrow = leakage, thick dark = deep.
  - Card spec: Problem and Solution one sentence each; Wins ≤6 words each; ADR callout in amber. "If the diagram needs a paragraph to be understood, redraw the diagram."
  - Diagram patterns: Mermaid graph or sequence, hand-built boxes and SVG arrows, cross-section bands, mass diagram (interface vs implementation rectangles), call-graph collapse.
  - Style: editorial, stone/slate, one accent, about 320px diagrams.
  - Tone: "Use exactly" and "Never substitute" word lists. Wins in glossary terms, never "easier to maintain" or "cleaner code".
- **Artifacts:** a temp HTML report (outside the repo), `GLOSSARY.md`, `docs/adr/NNNN-*.md`.
- **Calls:** codebase-design, grilling, domain-modeling. **Called by:** user only. diagnosing-bugs points here.
- **Harness:** subagent, OS opener commands, network for the CDNs.
- **Distinctive ideas:** a hot-spot-weighted scan (YAGNI applied to refactoring). The deletion test as a filter. Visual before/after report with tight word budgets. "Report first, then grill one". ADRs as memory against re-suggestion.
- **Weaknesses:**
  - Weaker models skip the report and grill for hours. There is no documented no-grill mode.
  - The CDN dependency breaks offline, under SRI hooks, and in locked-down environments, and the agent never renders the page so cannot see it.
  - It rarely says "the codebase is fine".
  - No guidance for one candidate per session; the doc recommends it.
  - Weak on large legacy repos.
  - Doc claims it names `Agent` with `subagent_type=Explore`, but the current SKILL.md is neutral, so the doc lags.
  - The vocabulary ban list is repeated from codebase-design (duplication).

### domain-modeling (engineering)

- **Frontmatter:** `description: Build and sharpen a project's domain model. Use when discussing codebase terminology, writing or editing a GLOSSARY.md, or recording or editing an ADR.` Model-invoked. Replaced `/ubiquitous-language`. The file was `CONTEXT.md` / `CONTEXT-MAP.md` until 1.3.0.
- **Purpose:** The **active** discipline of changing the domain model (ubiquitous language plus ADRs) mid-design. "Merely *reading* `GLOSSARY.md`... is not this skill."
- **Workflow (during the session):**
  - **Challenge against the glossary** at once ("Your glossary defines 'cancellation' as X, but you seem to mean Y").
  - **Sharpen fuzzy language** ("'account': do you mean the Customer or the User?").
  - Stress-test relationships with invented edge-case **scenarios**.
  - **Cross-reference with code** ("Your code cancels entire Orders, but you just said...").
  - **Update GLOSSARY.md inline** the moment a term resolves ("Don't batch these up").
  - Offer ADRs sparingly.
- **File layout:** single context = root `GLOSSARY.md` plus `docs/adr/`. Multi-context = root `GLOSSARY-MAP.md` listing contexts and relationships, with a per-context `GLOSSARY.md` and `docs/adr/` (root ADRs are system-wide). Create files lazily. If the context is unclear, ask.
- **GLOSSARY-FORMAT.md:** `# {Context}`, a 1–2 sentence description, `## Language`, then entries as `**Term**:` + 1–2 sentence definition + `_Avoid_: synonyms`. Rules: be opinionated; define what it IS, not what it does; project-specific terms only (no general programming concepts); group under subheadings when clusters emerge. GLOSSARY-MAP format: `## Contexts` (links with one-liners) and `## Relationships` (`**Ordering → Fulfillment**: emits OrderPlaced...`). "Totally devoid of implementation details": not a spec or scratch pad.
- **ADR-FORMAT.md:** `docs/adr/0001-slug.md`, sequential (scan for the highest number and add one). Template: a title plus 1–3 sentences (context, decision, why). "An ADR can be a single paragraph." Optional Status (`proposed | accepted | deprecated | superseded by ADR-NNNN`), Considered Options, Consequences. **Three-gate bar, all required:** hard to reverse, surprising without context, the result of a real trade-off. Qualifying kinds: architectural shape, integration patterns between contexts, lock-in tech choices, boundary/scope decisions ("explicit no-s are as valuable as the yes-s"), deliberate deviations, constraints not visible in code, non-obvious rejected alternatives.
- **Calls:** none. **Called by:** grill-with-docs, improve-codebase-architecture, wayfinder, triage.
- **Harness:** none special.
- **Distinctive ideas:** inline glossary writes as session output. `_Avoid_` lists as synonym control. The three-gate ADR bar. Minimal one-paragraph ADRs. Lazy file creation. Multi-context map.
- **Weaknesses:**
  - The most-reported failure is glossary bloat into a running spec (500–3000 lines). The guidance is too weak to prevent it.
  - Models often load grilling but skip this skill when a wrapper names both.
  - Does not search the issue tracker for past naming decisions (#717).
  - ADR conventions are bundled and not overridable (#557).
  - The three gates appear in both SKILL.md and ADR-FORMAT.md (duplication).
  - The doc concedes glossaries may help humans more than agents, and that an unreviewed agent-written glossary is worse than none.

### grill-with-docs (engineering)

- **Frontmatter:** `description: A relentless interview to sharpen a plan or design, which also creates docs (ADR's and glossary) as we go.` `disable-model-invocation: true`.
- **Body (whole skill):** "Call the Skill tool twice, for "grilling" and "domain-modeling"."
- **Purpose:** The stateful, in-repo grilling session and head of the main chain. It leaves `GLOSSARY.md` and ADRs on disk.
- **Artifacts:** `GLOSSARY.md` (or the per-context one through `GLOSSARY-MAP.md`) and `docs/adr/`. Every other decision stays in the conversation, so hand the conversation to `to-spec` rather than clearing it.
- **Calls:** grilling and domain-modeling. **Next:** to-spec (or implement for small changes). **Called by:** the user. wayfinder may hand parts of a map to it.
- **Distinctive ideas:** a pure composition skill (a router of two primitives). Documented uses: "help me document my repo", "make my GLOSSARY.md more concise", scaffolding a brownfield glossary.
- **Weaknesses:**
  - A one-line delegation that fails when the dependencies don't load: all questions at once, no recommendations, no files.
  - File writes silently skipped inside other orchestration layers.
  - Decisions not captured anywhere durable get softened downstream by to-spec.
  - Open-ended closing message.
  - The name is disliked (proposed rename: `grill-domain-model`).

### wizard (engineering)

- **Frontmatter:** `description: Generate an interactive bash wizard that walks a human through steps only they can perform. Use when provisioning infrastructure, setting up credentials or CI secrets, walking an unfamiliar third-party dashboard, or running a one-off migration or cutover. Don't invoke this for steps the agent can perform itself.` Model-invoked (was user-invoked, and promoted out of `in-progress/` in v1.2).
- **Purpose:** Instead of dumping manual steps into chat, the agent writes a bash script that walks the human through them. It opens URLs, captures values, writes `.env` and GitHub secrets, and confirms before irreversible actions. The agent never runs it.
- **Workflow:**
  1. **Scope.** Read `.env*`, `README`, `docker-compose*`, framework config, and `.github/workflows/*` (every `secrets.*`/`vars.*` reference is a value to produce). For a migration, read the current state, the target state, and the irreversible actions between. Show the ordered stages and confirm. *Done when* every value has a source, a destination (`.env`/secret/both/nowhere), and a secret/public flag.
  2. **Map journeys** per stage ("Dashboard → Developers → API keys → Reveal test key → copy"). "never invent steps". Ask or check the docs. *Done when* "a stranger could follow".
  3. **Author.** Copy `template.sh` and replace the example stage. Helpers: `stage`, `say`/`step`/`note`/`warn`, `open_url`, `ask`/`ask_secret`, `write_env`, `set_secret`/`set_var`, `pause`/`confirm`, `banner`, `finish`. Set `TOTAL_STAGES`. Rules: open the URL before asking for its value; `ask_secret` for secrets; `write_env` every persisted value; `set_secret` only what CI needs; `confirm` before irreversible steps; one focused task per stage (the screen clears). Never edit the library above the `STAGES` marker.
  4. **Verify statically.** `bash -n`, `shellcheck`, `chmod +x`. Don't run it. Trace that every value lands where it should and every `set_secret` name matches a CI reference. Tell the user how to run it. If it is a repeatable path, commit it and link it from the README.
- **template.sh features:** tput colours with a fallback. Screen clear (no-op when piped). Cross-platform `open_url` (wslview → explorer.exe → xdg-open → open). Re-run defaults read from the existing `.env` (`_existing` decodes single or double quotes). Hidden `read -rs` secrets. Idempotent upsert creating `.env` at 0600. `gh secret`/`gh variable` with graceful skip recording. Closing summary of what was written and what is "still to do by hand". The whole body lives inside `run_wizard` so "an edit mid-run can't break it".
- **Artifacts:** a script in a scratch path or `scripts/` (ephemeral by default), `.env`, GitHub secrets and vars.
- **Calls:** none. **Neighbours:** setup-matt-pocock-skills, implement.
- **Harness:** bash, optional `gh` CLI. On Windows it needs WSL or Git Bash.
- **Distinctive ideas:** "executable README". Secrets never enter model context (the human runs it). Fixed shared UX library. Scoping as a discovery tool for hidden prerequisites.
- **Weaknesses:**
  - No back button; recovery is Ctrl-C and re-run.
  - Doesn't check third-party state.
  - `set_var` successes aren't recorded in the `finish` summary (only skips are).
  - The doc claims "progress with time remaining", but the template shows only stage N/M.
  - "Remembers values" works only for values written to `.env`, not secrets-only ones.

### Productivity README

Splits the set into **user-invoked** (grill-me, handoff, teach, to-questionnaire, wait-what), where Claude uses `disable-model-invocation: true` and Codex uses `policy.allow_implicit_invocation: false`, and **model-invoked** (grilling, writing-for-agents), which have rich trigger phrasing.

### grilling (productivity)

- **Frontmatter:** `description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.` Model-invoked. It is the primitive.
- **Purpose:** Interview "relentlessly until you reach a shared understanding", mapping a **design tree**.
- **Workflow:**
  - Work in **rounds**. The **frontier** is the decisions whose prerequisites are settled. Ask the whole frontier in one round, numbered, each with a recommended answer, then wait.
  - Format: `❓ **Q1** - **<title>**: <body>`, then `➡️ <recommended answer>`, separated by `---`. "Word each question so "yes" accepts your recommended answer."
  - Recompute the frontier after each round. A question that depends on another open question in this round goes to a later round.
  - **Facts vs decisions:** "Finding _facts_ is your job, never the user's." Dispatch a fresh-context subagent for environment facts without blocking (only the downstream questions wait). Decisions are the user's.
  - **Done** when the frontier is empty. "Do not act on it until the user confirms" a shared understanding.
- **Artifacts:** none.
- **Calls:** fact-finding subagents. **Called by:** grill-me, grill-with-docs, improve-codebase-architecture, wayfinder, triage. Absorbed `batch-grill-me`.
- **Harness:** subagents, Skill tool.
- **Distinctive ideas:** frontier-based batching (about 13 questions in 3 rounds). A recommendation on every question. Facts and decisions as separate jobs. Non-blocking research. A confirmation gate before acting. No cap on question count (deliberate).
- **Weaknesses:**
  - The frontier is judged by the model, not computed, so dependencies get missed.
  - Weaker models skip the confirmation gate and start building, or answer their own decisions (most often when another skill runs grilling to resolve a ticket).
  - Long sessions drift into the "dumb zone".
  - The one-question-at-a-time opt-out works only through a CLAUDE.md line ("When grilling, ask one question at a time.").
  - No async mode by design.
  - The user's own CLAUDE.md here adds a Decide/Ask split that overrides "ask every question".

### grill-me (productivity)

- **Frontmatter:** `description: A relentless interview to sharpen a plan or design.` `disable-model-invocation: true`.
- **Body:** "Call the Skill tool with "grilling"."
- **Purpose:** The stateless, portable, user-invoked front door to grilling, usable for non-code topics. The doc advises a fresh conversation, plan mode off, and an active user (pushback, "I don't know"). Ungrillable questions go to `prototype`. Hand the conversation to `to-spec` if it turns out to be software.
- **Weaknesses:** a one-liner that is broken if `grilling` isn't installed or doesn't load. "Passivity" failure ("agreed, agreed, agreed"). Model quality matters a lot.

### handoff (productivity)

- **Frontmatter:** `description: Compact the current conversation into a handoff document for another agent to pick up.` `argument-hint: "What will the next session be used for?"` `disable-model-invocation: true`.
- **Purpose:** Write a portable handoff file so a fresh agent can continue. The point is **portability**, not compression.
- **Workflow:** write a summary to the OS temp dir (`$TMPDIR` → `/tmp` → `%TEMP%`), not the workspace. Include a **"suggested skills"** section. Don't duplicate existing artifacts (specs, plans, ADRs, issues, commits, diffs); reference them by path or URL. Redact secrets and PII. Tailor the content to the argument.
- **Triggers (doc):** swapping harness, moving directory or repo, sending to a colleague, forking a side task (the prototype round-trip). Otherwise use `/compact`. Doc framing: `/compact` keeps intent, `/clear` keeps nothing, `/handoff` keeps the work able to move.
- **Weaknesses:**
  - No filename convention, so the path is easy to lose.
  - Temp is cleared in some environments (Codex) and on reboot.
  - Captures "the what, not the why".
  - Unverified beliefs get written as facts and the next agent trusts them.
  - Pasting the summary into a shell mangles backticks and `$(...)`.

### teach (productivity)

- **Frontmatter:** `description: Teach the user a new skill or concept, within this workspace.` `disable-model-invocation: true`. `argument-hint: "What would you like to learn about?"`
- **Purpose:** A stateful, multi-session teaching workspace in the current directory, grounded in cited high-trust sources. "Never trust your parametric knowledge."
- **Workspace files:**

  | Path | Holds |
  | --- | --- |
  | `MISSION.md` | The reason for learning (MISSION-FORMAT: Why / Success looks like / Constraints / Out of scope). One per workspace, concrete, no longer than a screen. |
  | `RESOURCES.md` | Grouped Knowledge / Wisdom (Communities). Every entry annotated "Use for:". High-trust only. `## Gaps`. Pruned ruthlessly. |
  | `learning-records/0001-slug.md` | ADR-style: title plus 1–3 sentences. Optional Status `active \| superseded by LR-NNNN`, Evidence, Implications. |
  | `lessons/0001-name.html` | Self-contained lessons. |
  | `reference/*.html` | Printable cheat-sheets. |
  | `assets/*` | Reusable components: shared stylesheet first, quiz widgets, simulators. |
  | `NOTES.md` | User preferences. |
  | `GLOSSARY.md` | From teach's own GLOSSARY-FORMAT.md, but SKILL.md doesn't link to it. |

  Write a learning record when the user shows real understanding, discloses prior knowledge (including its depth), corrects a misconception, or the mission shifts. "Coverage is not learning."
- **Workflow / philosophy:**
  - With no mission, interview for one first. Confirm before changing it, and add a learning record when it changes.
  - Fill RESOURCES before teaching.
  - Pick the next lesson from the **zone of proximal development** (learning records plus mission).
  - Teach the knowledge, then drill skills with a tight, automatic feedback loop. "For acquiring knowledge, difficulty is the enemy". For skills, difficulty is the tool.
  - Aim for **storage strength** over **fluency** (retrieval practice, spacing, interleaving).
  - Lessons: short, beautiful ("Think Tufte"), one tangible win, citations throughout, one recommended primary source, links to sibling lessons and references, a reminder to ask follow-ups, opened through the CLI.
  - Build lessons from `assets/` ("Reuse is the default").
  - Quizzes: answers of equal length, correct position varied.
  - Wisdom questions: attempt an answer, then point to a **community**, respecting an opt-out.
- **Calls:** none. **Neighbours:** handoff (detour from grilling into teaching), research.
- **Distinctive ideas:** Knowledge / Skills / Wisdom split. Learning records as ADRs for a learner. Mission as compass. Component library across lessons. Glossary terms added only once the user can use them.
- **Weaknesses:**
  - The orphaned GLOSSARY-FORMAT.md (#559). SKILL.md also says glossaries live in `reference/*.html`, which conflicts.
  - Quiz answer is always option A (33/33). The real fix is a shuffling component.
  - No initial knowledge assessment (#725).
  - No spaced-repetition scheduling or exit criteria.
  - Hallucinated procedures (Rubik's moves).
  - Wiki-style `[[GLOSSARY.md]]` links in LEARNING-RECORD-FORMAT clash with the plain-Markdown links elsewhere.

### to-questionnaire (productivity)

- **Frontmatter:** `description: Turn a decision you can't fully answer into a questionnaire for someone else to fill in.` `disable-model-invocation: true`.
- **Purpose:** Produce a Markdown discovery questionnaire for one recipient who holds the missing knowledge. "**Grill the send, not the subject.**"
- **Workflow:**
  1. Who is it going to? (role, expertise, relationship) in one exchange.
  2. What do you need back? (the concrete decisions or facts) in one exchange.
  3. Write `to-questionnaire-<slug>.md` in the cwd and report the path. *Done when* every item from step 2 is covered.
- **Template:** `# Title`; `**Purpose:**`; `**From:** / **To:** / **How your answers will be used:**`; `## Context` (one paragraph); `## How to answer` (deadline, effort, "I don't know" welcome); themed `##` sections with `### question`, an optional `_Why this matters:_` line, and a `>` answer stub; `## Anything else?`. Most important first. One idea per question.
- **Calls:** none. It does not call grilling despite "grill". **Used** mid-grilling in the same conversation.
- **Weaknesses:** single recipient only. No branching. No ingest step, so it relies on the same-session context. No delivery. The step list has a stray blank line (cosmetic).

### wait-what (productivity)

- **Frontmatter:** `description: "Stop. That last message did not land: re-pitch it."` `disable-model-invocation: true`.
- **Body (one sentence, in the user's voice):** re-pitch "that" with a little context, in **ASD-STE100 Simplified Technical English**, using the ubiquitous language from `GLOSSARY.md` (follow `GLOSSARY-MAP.md` if there are several).
- **Distinctive ideas:** the leading word **wait** names the *listener's* state, not the output ("be concise" produces clipped fragments). Deliberately tiny, because long anti-verbosity skills make the model verbose. Reuses tokens already present in CLAUDE.md and GLOSSARY.md. "that" lets the agent choose how far back to go.
- **Weaknesses:** the doc assumes the user's global CLAUDE.md already mentions STE100 (Matt's personal setup). The doc says "three lines" but the body is one sentence. A fix after the fact only. The real fix is a shared glossary.

### writing-for-agents (productivity)

- **Frontmatter:** `description: Writing documents for agents. Use when creating or editing skills, or modifying AGENTS.md or CLAUDE.md.` Model-invoked. Renamed from `writing-great-skills` in v1.1.
- **Purpose:** A reference for any document an agent consumes. The goal is predictability of *process* ("the agent takes the same _process_ every run"), not of output.
- **Content (all reference):**
  - **Context pointers:** a reference in context that names out-of-context material plus its trigger condition (a skill description, an AGENTS.md line). "The pointer's _wording_, not its target, decides" reach. A weak pointer to must-have material is a "variance bug": sharpen the wording before inlining. Pointer rules: front-load the leading word, one trigger per branch (collapse synonyms), cut identity the body already carries.
  - **Two loads:** context load (always-loaded tokens) vs cognitive load (the human as index, "the price of human agency").
  - **Information hierarchy:**
    1. In-file step.
    2. In-file reference (a flat peer set is fine).
    3. Disclosed reference behind a pointer.

    **Progressive disclosure** protects the hierarchy. Branching test: "inline what every branch needs", and disclose what only some branches reach. **Co-location:** keep a concept's definition, rules and caveats under one heading. **Sprawl** is the failure mode.
  - **Completion criteria:**
    - **Clarity** guards against **premature completion**, which the pull of post-completion steps drives. Sharpen the bound first. Hide later steps (split) only across a real context boundary, such as a subagent or handoff.
    - **Demand** drives **legwork** ("Every modified model accounted for"). The strongest criteria are "checkable and exhaustive".
  - **When to split:** by sequence (to stop rushing), or by invocation (SKILL-MECHANICS).
  - **Leading words:** pretrained concepts (_lesson_, _fog of war_, _tracer bullets_) repeated as tokens. They anchor both execution and invocation. Examples: "fast, deterministic, low-overhead" → _tight_; "a loop you believe in" → _red_. Coined words recruit no priors. **Negation** failure: prohibition primes the forbidden behaviour, so prompt the **positive** and pair any hard guardrail with a positive target.
  - **Pruning:** single source of truth, no duplication. The environment is a source of truth, and restating it is a **cache** (cache only what the agent can't look up). Check relevance, against **sediment**. Hunt **no-ops** sentence by sentence (a model-relative test settled by running the document), deleting whole sentences. A weak leading word is a no-op too (_relentless_ beats _be thorough_).
- **SKILL-MECHANICS.md:**
  - **Model-invoked** means a description is always loaded (permanent context load), other skills can reach it, and it can serve as a home for shared reference.
  - **User-invoked** (`disable-model-invocation: true`) means zero context load but cognitive load. The description becomes human-facing with no triggers. No other skill can reach it.
  - Choose model-invocation only when the agent or another skill must reach the skill.
  - Shared reference used only by user-invoked skills goes in a plain external file.
  - Split off a model-invoked skill when it has a distinct trigger leading word.
  - **Router skill:** one user-invoked skill that names the others ("can only hint, never fire them").
- **Calls:** none. **Called by:** retro (before proposing steering files).
- **Weaknesses:**
  - No eval, so "done" is judged by hand.
  - Matt's own skills break its rules in places: "Don't" anti-pattern lists (negation), the ADR gates duplicated, the vocabulary ban list duplicated, and model-invoked references (codebase-design) with no stopping rule.
  - The rule that a user-invoked skill can't be reached by other skills conflicts with improve-codebase-architecture and grill-with-docs being user-invoked composition skills. That is consistent, since they are callers, not callees, but it means no skill can chain into them.
  - Very abstract, with few worked before/after examples.

---

## 2. Core philosophy

- **Feedback loops decide outcomes.** Debugging lives or dies on a *tight, red-capable* loop; TDD is a red→green loop; teaching wants "as tight as possible" automatic feedback; prototypes exist so a human can feel the model. Theory comes only after a loop exists.
- **Design = deep modules at real seams.** A small interface over a lot of behaviour. Depth is measured as leverage, not line ratio. Seams are earned by two adapters. The deletion test separates real modules from pass-throughs. The interface is the test surface, so tests that reach past it mean the module is mis-shaped. Architecture work aims at "testability and AI-navigability".
- **Test behaviour, not structure.** Public interfaces only, mocks only at system boundaries, expected values from an independent source, vertical slices, seams agreed in advance. Refactoring is review work, kept out of the build loop.
- **Language is infrastructure.** One ubiquitous language (GLOSSARY.md with `_Avoid_`) plus one architecture vocabulary (codebase-design). Banned synonyms. Terms written down the moment they settle. Shared tokens across prompts, docs and code make pointers fire reliably.
- **Record few, durable decisions.** ADRs only when hard to reverse, surprising, and a real trade-off, in one paragraph. ADRs exist partly to stop future agents re-suggesting rejected ideas.
- **Humans decide; agents find facts.** Grilling recommends but waits for decisions, looks facts up itself, and gates on confirmation. Wizards keep humans for steps only they can do, while the agent writes the program. to-questionnaire extracts knowledge from the person who has it.
- **YAGNI and throwaway work.** Prototypes answer one question, are unpolished, and are kept only as evidence on a branch. Architecture scans focus on hot spots. Wizards and research files are ephemeral by default. Create files lazily.
- **Primary sources over parametric memory.** research and teach both distrust the model's own knowledge and require citations to sources that own the claim.
- **Writing for agents is about variance, not output.** Every line spends context or cognitive load. Prefer leading words, positive phrasing, progressive disclosure, sharp completion criteria and ruthless no-op pruning. "Delete, not explain."
- **Composition over duplication.** Primitives (grilling, domain-modeling, codebase-design) are single sources of truth, and front doors (grill-me, grill-with-docs) are one-line delegations. This costs reliability, because named skills don't always load.
- **Accept imperfect compliance.** The docs openly say agents don't follow the rules 100%, and they choose not to add stricter wording that would constrain the model's creativity.

## 3. Shared vocabulary & conventions

**Architecture (codebase-design):** module, interface, implementation, depth / deep / shallow, seam (external vs internal), adapter, port, leverage, locality, deletion test, deepening, dependency categories (in-process, local-substitutable, ports & adapters, mock), "replace, don't layer", design it twice. Banned: component, service, unit, API, signature, boundary, layer/wrapper (for module).

**Testing/debugging:** red, green, tight loop, red-capable, vertical slice, tracer bullet, horizontal slicing, implementation-coupled, tautological, pre-agreed seam, correct seam, system boundary, HITL loop, `[DEBUG-xxxx]` tags, minimise / load-bearing, falsifiable hypothesis.

**Planning/interview:** design tree, frontier, round, recommended answer (`❓`/`➡️`), facts vs decisions, shared understanding, grillable vs ungrillable, the send vs the subject, gap.

**Domain:** ubiquitous language, `GLOSSARY.md`, `GLOSSARY-MAP.md`, context, `_Avoid_`, ADR, three gates.

**Writing for agents:** context pointer, branch, context load, cognitive load, information hierarchy, in-file step, in-file reference, disclosed reference, progressive disclosure, co-location, sprawl, completion criterion, premature completion, post-completion steps, legwork, demand, leading word, negation, single source of truth, duplication, cache, relevance, sediment, no-op, model- vs user-invoked, router skill.

**Teaching:** mission, zone of proximal development, fluency vs storage strength, desirable difficulty, knowledge / skills / wisdom, lesson, reference document, component, learning record, community.

**General:** primary source vs secondary source, AFK, throwaway branch, stateful vs stateless, reference vs driver skill, harness.

**File/path conventions:**

| Item | Convention |
| --- | --- |
| Domain glossary | Root `GLOSSARY.md`, or root `GLOSSARY-MAP.md` plus a per-context `GLOSSARY.md` |
| ADRs | `docs/adr/NNNN-slug.md`, sequential, lazy. Per-context `docs/adr/` in multi-context repos |
| Teach workspace | `MISSION.md`, `RESOURCES.md`, `NOTES.md`, `lessons/NNNN-*.html`, `reference/*.html`, `learning-records/NNNN-*.md`, `assets/` |
| Temp outputs | Handoff doc and `architecture-review-<timestamp>.html` go in `$TMPDIR` → `/tmp` → `%TEMP%`, never the repo |
| Questionnaire | `to-questionnaire-<slug>.md` in the cwd |
| Prototype evidence | Throwaway `prototype/<name>` branch with a context pointer from the issue. Research uses `research/<name>` (wayfinder) |
| Wizard | Scratch path or `scripts/`, built from the fixed `template.sh` library |
| Secrets | `<REDACTED>` in shown output. Loops built against env vars. Wizard uses hidden entry, `.env` at 0600, and `gh secret` |
| Cross-skill call phrasing | "Call the Skill tool with "X"" |
| Codex parity | `agents/openai.yaml` in every skill |
