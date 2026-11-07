# E. pstack principles + craft skills (vs Matt Pocock)

Sources: `cursor-plugins/pstack/skills/principle-*` (24), `no-comments`, `unslop`, `technical-writing`, `typescript-best-practices` (+ `references/patterns.md`), `tdd`, `teach`. Compared against `mattpocock/skills/**`. Every file in the slice was read in full. Each principle dir holds only `SKILL.md`.

Clone check: the 5 "stub" principles (see §0) match `git show HEAD:` byte-for-byte except CRLF. The duplicate copy at `cursor-plugins/harness/pstack/claude-code/skills/` is identical. So the thin bodies are upstream state, not a bad clone.

## 0. Structural facts that matter for the merge

- **All 24 principles and all 6 craft skills set `disable-model-invocation: true`.** None of them auto-fires from its description. Principles reach the model only through `poteto-mode`'s inline index (or `poteto-agent`, which reads poteto-mode in full), through explicit cross-links from other skills, or when the user types `/principle-<name>`.
- **The description holds the core rule. The body holds only the delta.** Several bodies never state the main rule, because the frontmatter description and the poteto-mode index already do. Read on its own, a body looks broken:
  - `encode-lessons-in-structure` body is only the fallback ("If the lesson needs judgment and cannot be encoded...") plus a corollary. The rule itself ("encode the rule as a lint, metadata flag, runtime check, or script") lives only in the description.
  - `exhaust-the-design-space` body is one sentence ("also applies to product design decisions... feel, not logic").
  - `guard-the-context-window` body is the Why plus one bullet ("Size phases and cap scope").
  - `laziness-protocol` body is two bullets (consolidate decisions, minimize the diff). "Bias toward deletion" is only in the description.
  - `migrate-callers-then-delete-legacy-apis` body is one bullet (update or delete tests) plus "When this applies".
  - This looks like deliberate no-op pruning, close to Matt's writing-for-agents "Hunt no-ops" and "Cut identity the body already carries". **Merge implication:** if principles become model-invoked or are read standalone, fold the description's rule back into the body. Otherwise five files say almost nothing.
- **Citation contract** (poteto-mode L15): "name each principle that shaped a decision and the specific choice it changed. Cite only principles whose leaf SKILL.md you read this session." Guide 08: "A principle citation with no decision behind it means the agent named the rule without applying it." Build-the-lever adds a check you can verify: "If you cited it and there is no codemod, script, generator, or delegate skill in the diff, you didn't apply it."
- **Names as steering vocabulary.** Guide 08 is titled "Steer with principle names": "You don't invoke principles. You use their names to steer." The user types "apply prove it works. run the real import flow." This is Matt's **leading word** idea (writing-for-agents) at the level of a whole rule. That is a strong synergy for a merge.

## 1. Per-principle notes

Format: **description** / **core rule** / **application (triggers, checks)** / **Matt overlap**.

### Core group (poteto-mode index)

**1. laziness-protocol**
- Desc: refactoring, sizing a diff, or tempted to add abstractions/layers/signal threading. Bias toward deletion.
- Rule: "Make the smallest change that solves the problem." Put a repeated choice behind one source of truth and pass it on as a simple flag.
- Apply: trigger is the urge to add a layer. Check: is the diff minimal, and does each decision live in one place? Other principles cite it as the cap on lever size ("smallest script... never a framework") and on attack-the-premise ("remove the condition instead of compensating").
- Matt: **agrees.** writing-for-agents "single source of truth" (for prose). codebase-design locality ("Fix once, fixed everywhere"). code-review smell Speculative Generality ("delete it; inline back until a real need shows"). improve-codebase-architecture "Scope before you scan: YAGNI". Also the same ethos as the user's own ponytail mode.

**2. foundational-thinking**
- Desc: before writing logic. Core types, scaffold-vs-feature sequencing, what concurrent actors share.
- Rule: "Get the data shape right before writing logic." Structural decisions protect option value. Code-level decisions protect simplicity.
- Apply: trace every access pattern. "DRY the structure, not every line." "Three similar statements still beat a premature abstraction." Scaffold first (CI, lint, test infra, shared types): "does every subsequent phase benefit from this existing?" Concurrency corollary. "Subtraction comes before scaffolding."
- Matt: **mostly agrees.** Scaffold-first matches retro ("an un-linted repo is a standing missed opportunity") and setup-pre-commit. "Each increment should land a coherent abstraction or deepen one" matches codebase-design deepening. **Mild conflict:** "three similar statements beat a premature abstraction" versus Matt's code-review smell "Duplicated Code → extract the shared shape". Matt's smells are judgement calls, so this is a tension, not a contradiction.

**3. redesign-from-first-principles**
- Desc: integrating a new requirement into an existing design.
- Rule: "Redesign as if the requirement had been a foundational assumption from the start."
- Apply: read every affected file. Ask "if we were writing this from scratch with this new requirement, what would we build?" Propagate the change through types, docs, examples, and rationale. Design the whole thing, then deliver it in increments.
- Matt: **partial overlap, agrees.** The closest are codebase-design/DEEPENING and improve-codebase-architecture (restructure rather than layer). Matt has no explicit "pretend it was always there" rule. DEEPENING's "replace, don't layer" is the testing analog.

**4. attack-the-premise**
- Desc: two or more fixes that share one premise have failed the same gate.
- Rule: "suspect the premise, not the fixes." Write the premise down and test it before the next fix.
- Apply: write down the one sentence every failed fix assumed. Find an observation that would come out differently if the premise were false. Look at how the failures are distributed, not only how big they are. Make the check rerunnable (lever). Stop condition: "Do not start the next fix before the premise is written down and tested."
- Matt: **agrees, different angle.** diagnosing-bugs Phase 3 requires 3–5 ranked, *falsifiable* hypotheses up front ("Single-hypothesis generation anchors on the first plausible idea"), which prevents the failure that attack-the-premise recovers from. Matt is preventive. pstack is the circuit-breaker after repeated failure. A merge should keep both.

**5. subtract-before-you-add**
- Desc: sequencing an addition, refactor, or rewrite. Remove dead code, redundant validators, and stubs first.
- Rule: "remove complexity first, then build. Default to subtraction."
- Apply: removal before construction. "Cut before you polish." Design for observed usage. No speculative validators. Simplify prompts. Delete a reference that has no novel content instead of leaving a stub.
- Matt: **agrees.** Speculative Generality smell, YAGNI scoping, and writing-for-agents pruning ("sediment", "no-ops"). The prompt-simplification bullet is Matt's whole Pruning section in one line.

**6. minimize-reader-load**
- Desc: reviewing or shaping code that is hard to trace.
- Rule: maintainability is reader work, measured on two axes: "**layers to trace**" and "**state to hold**".
- Apply: collapse one-caller wrappers and adapters with no second implementation. Collapse pass-through layers. "Demand interface compression." Shrink state scope (pure > locals > fields > module > globals). "Derive instead of sync." Name the invariant at the boundary. Test: "where does X come from?" and "what can change X?" in under 30 seconds.
- Matt: **strong agreement, Matt's version is deeper on the module axis.** codebase-design: deep vs shallow, the deletion test, "One adapter means a hypothetical seam. Two adapters means a real one." (identical to pstack's "adapters with no second implementation"). code-review smells Middle Man and Message Chains. pstack adds the **state-to-hold** axis, which Matt lacks. Matt adds the vocabulary (module, interface, seam, depth, leverage, locality). **Vocabulary conflict:** pstack says "boundary" throughout. Matt explicitly rejects "boundary" (overloaded with DDD) in favor of seam/interface.

**7. outcome-oriented-execution**
- Desc: planned rewrites and migrations with explicit phase boundaries.
- Rule: "Prioritize end-state integrity over transitional stability."
- Apply: planned, scoped, reversible breakage is fine. Declare where breakage is acceptable, keep high-signal checks on touched areas, and require full static and runtime verification at completion.
- Matt: **tension.** to-tickets vertical slices: "A completed slice is demoable or verifiable on its own". Every slice works end to end, which is the opposite default. They reconcile because pstack limits this to planned rewrites with declared phase boundaries and Matt is about feature delivery. Both still agree on "no throwaway compatibility code".

**8. experience-first**
- Desc: product, UX, or feature-scope tradeoffs.
- Rule: "When implementation convenience conflicts with user delight, choose delight."
- Apply: justify every feature. "Ship less, ship better." Prototype in throwaway HTML. Get the details right. Tighten the core loop. The "user" includes the importing colleague and the next maintainer. Experience-first governs the *target*. Foundational thinking governs the *sequence*.
- Matt: **weak overlap, agrees.** prototype/UI.md (several radically different UI variants) and teach ("beautiful... Think Tufte"). Matt has no product-taste principle.

**9. exhaust-the-design-space**
- Desc: a novel UI interaction or architecture decision with no precedent. Build 2–3 competing prototypes and compare them side by side.
- Rule: (description only) prototype competing options before committing. The body adds that it covers decisions where UX "depends on feel, not logic".
- Apply: triggered by the absence of precedent. In pstack it routes to the `architect` skill and the Prototype playbook.
- Matt: **strong agreement.** codebase-design/DESIGN-IT-TWICE: "Spawn 3+ sub-agents in parallel... Each must produce a **radically different** interface", each with a distinct constraint (minimal interface, max flexibility, common caller, ports & adapters), then compare on depth, locality, and seam placement and "Be opinionated". prototype/UI.md does the same for UI. Matt's version is far more concrete. pstack's file is a one-line stub.

**10. build-the-lever**
- Desc: any non-trivial work. Build the tool that does or proves it.
- Rule: "When the work isn't trivial, build the tool that does it instead of doing it by hand." A script "turns 'trust me' into 'run this'."
- Apply: do the first unit by hand, then build the tool and diff it against the hand version. Make it safe to rerun. "A deterministic lever beats fan-out." When you fan out, write the lever as a skill the delegates read (recipe, verification contract, do-not-touch fences), kept outside their write scope. "The bar is triviality, not repetition." Self-check: no script, codemod, or skill in the diff means it was not applied.
- Matt: **agrees.** diagnosing-bugs Phase 1 ("Build a feedback loop... **This is the skill.**", 10 ways to build one). wizard (script even the human steps). setup-ts-deep-modules (prove the rule bites: pass, fail, pass). Matt's implement-spec uses context pointers and skills for subagent briefs, the same as "write the lever as a skill they all read".

### Architecture group

**11. model-the-domain**
- Desc: stateful logic, or code that branches a lot or repeats a shape assumption across files.
- Rule: "Encode the real domain in a data structure instead of scattering it across conditionals."
- Apply: reach for a state machine, typed model, registry or lookup or discriminated union, reducer, or a domain-organized module ("Execution order is not ownership"). Don't force it ("Prefer boring code if the current shape is already clear"). Skip signal: a new feature grows an if/else chain by one branch, or a second boolean must stay in sync. poteto-mode makes this a non-negotiable for "Any code".
- Matt: **name collision, different concept.** Matt's `domain-modeling` is about *language* (GLOSSARY.md, ADRs, challenging terms). pstack's is about *data structures*. They complement each other, but a merged set must rename one, e.g. "model-the-domain-in-data" vs "domain-language". Content agreement: code-review smells Repeated Switches ("one map both sites share"), Primitive Obsession, and Data Clumps. Temporal decomposition matches Matt's Divergent Change and Shotgun Surgery.

**12. boundary-discipline**
- Desc: wiring validation, error handling, or framework adapters.
- Rule: "Place validation, type narrowing, and error handling at system boundaries. Trust internal code unconditionally."
- Apply: parse raw data into domain types at the boundary. Don't re-export transport or wire types. No redundant nil checks deep in the chain. Business logic goes in pure functions behind a thin shell. Tests: "Is this data crossing a system boundary right now?" and "Can this be a pure function that the shell just calls? If yes, extract it."
- Matt: **mostly agrees, one real conflict.** It agrees with tdd/mocking.md ("Mock at **system boundaries** only") and codebase-design "Return results, don't produce side effects." **Conflict:** improve-codebase-architecture lists as friction "pure functions [that] have been extracted just for testability, but the real bugs hide in how they're called (no **locality**)". pstack's "If yes, extract it" is the reflex Matt warns against. A merge should qualify extraction with locality. Also the "boundary" vs "seam" vocabulary clash.

**13. type-system-discipline**
- Desc: designing types, reviewing a signature, any statically typed language.
- Rule: "Make the compiler reject impossible states, mismatched primitives, and unhandled variants."
- Apply: brand semantic primitives, parse external data at every boundary, derive types from authoritative schemas, define errors out of existence. Delegates syntax to typescript-best-practices.
- Matt: **agrees but Matt has no equivalent skill.** The nearest are the code-review smell Primitive Obsession ("give the concept its own small type") and migrate-to-shoehorn (removes `as` in *tests*, consistent with "No `as` casts"). Odd gap given Matt's TypeScript background. pstack fills it.

**14. make-operations-idempotent**
- Desc: commands, lifecycle steps, and loops that run amid crashes, restarts, and retries.
- Rule: "converge to the correct state regardless of how many times they run or where the previous run stopped."
- Apply: derive each step from the current state, not from what the previous run intended. Leftovers (locks, temp files, claimed jobs) must be recognizable as stale "wherever the previous run could have stopped". Write to a temp path and rename. Three-question test (twice in a row, a crash at every point, convergence). "it depends on what state was left behind" means you need a reconciliation step.
- Matt: **minimal overlap, agrees.** Only wizard's "idempotent `.env` upserts". No conflict.

**15. migrate-callers-then-delete-legacy-apis**
- Desc: a new internal API while old callers still exist.
- Rule: "Migrate callers and delete the old API in the same wave instead of preserving compatibility layers."
- Apply: update tests to the new contract and delete tests that only protect old implementation details. Applies only when no external users depend on compatibility and the project can absorb breaking changes.
- Matt: **agrees.** DEEPENING "Testing strategy: replace, don't layer": "Old unit tests on shallow modules become waste... delete them." No migration-wave principle in Matt.

**16. separate-before-serializing-shared-state**
- Desc: concurrent actors might write the same file, branch, key, or object.
- Rule: "Eliminate the sharing first; serialize structurally only when one shared writer is a real invariant." "Instructions and conventions are not concurrency control."
- Apply: identify shared mutable state. By default give each actor its own file, key, branch, or dir and merge at read time (the `indexer-state.json` + `metrics-state.json` example). "Treat 'we need a lock' as a design smell."
- Matt: **agrees in practice.** implement-spec gives each implementer "its own worktree on its own branch" (the user's CLAUDE.md adopts this). Matt never states it as a principle.

### Verification group

**17. prove-it-works**
- Desc: after a task, before declaring done.
- Rule: "Verify every task output by checking the real thing directly."
- Apply: no proxies (mtimes, self-reports, cached screenshots, "it compiles"). "When verification fails, suspect the observation method before suspecting the system." Script the check and keep the output as a rerunnable artifact. Commit it only for big auditable work (show-me-your-work).
- Matt: **agrees.** diagnosing-bugs completion criteria (a command "you have **already run at least once** (show the invocation and its output)"). Phase 6 checklist. setup-ts-deep-modules' pass, fail, pass proof. Matt writing-for-agents "completion criterion" (clarity plus demand) is the authoring-side form.

**18. fix-root-causes**
- Desc: debugging. Trace each symptom to the first place the system went wrong.
- Rule: "fix the fault, not the place where it surfaced." "A guard is a fix only when the state it handles is legitimate."
- Apply: reproduce first. Ask "why" until you reach a wrong decision. Instrument and don't guess. Legitimacy test for guards (guards, retries, swallowed errors, and clamps hide bugs). Suspect persisted state after a restart. "Check for the pattern, not just the instance." A paragraph-long workaround comment means the code is wrong. Propose a cheap always-on signal for next time.
- Matt: **strong agreement, complementary.** diagnosing-bugs is the procedure (feedback loop, reproduce and minimise, hypotheses, instrument with tagged logs, regression test at a correct seam, cleanup). pstack is the judgement layer Matt lacks: the guard-legitimacy test, pattern-not-instance, and the always-on signal. Matt's "If no correct seam exists, that itself is the finding" has no pstack analog.

**19. sequence-verifiable-units**
- Desc: multi-step work, plus how you stack commits and PRs.
- Rule: "Order work as a sequence of small units, each ending in a state you can check, and don't advance until the current one is green."
- Apply: per-unit before/after bracket. Rebase onto clean trunk first. Run the check even when a lever made the edits. Delivery order is an argument: "the failing test first, then the fix on top"; subtraction before reshape; baseline before treatment.
- Matt: **agrees.** tdd "One slice at a time" and the tracer-bullet vertical slices. to-tickets slices "sized to fit in a single fresh context window". diagnosing-bugs Phase 5 order (test before fix). Implement-spec as the user configured it has one full test run per merge.

**20. test-behavior-not-implementation**
- Desc: writing, changing, or keeping a test.
- Rule: assert "what the code's users can observe", so the test fails when behavior breaks and survives internal change.
- Apply: two imagined edits. **Break the behavior** (the test must fail) and **Change the internals** (the test must pass). Hollow-test causes: an assertion looser than the contract, an expected value computed by the code under test, a restated constant, an assertion on data the test built. "The contract decides, not the shape of the assertion." An assertion of no call is fine when it is the contract, paired with a positive case. A mocked *external* service's payload is behavior. An exact error message is not, but the error type is. Invariants count as behavior.
- Matt: **near-duplicate of Matt tdd's "What a good test is" + Anti-patterns.** Matt's "Tautological" equals pstack's "expected value computed by the code under test". Both say derive expected values from the spec. **One real conflict:** Matt lists "verifies through a side channel (querying the database instead of using the interface)" as implementation-coupled, and tests.md's GOOD example reads back through `getUser`. pstack counts "a row written" as behavior ("effects on systems outside the code"). Matt also flags "Asserting on call counts/order" as a red flag. pstack allows call assertions when the contract promises them. pstack's two-edit test is the sharper, more checkable rule. Matt's seam framing tells you where to put tests. A merge should take the two-edit test plus Matt's seams and examples, and resolve the DB read-back question explicitly (pstack's "is the observer outside the code?" is a defensible tie-break).

**21. explain-the-number**
- Desc: before you measure, and before you trust, report, or act on a measured number.
- Rule: find what limits the number, and rule out that it measured something else.
- Apply: write the decision and the noise floor before the run. "Ask 'why not double?'", naming the limiter from a profile or counters, not from reading code. List alternative explanations (errors, cached or skipped work, dead code, an untuned side, noise, a piece too small to matter) and rule each out. Keep the run count, spread, and limiter with the number. Hands off to the `benchmark-checklist` skill.
- Matt: **weak overlap.** diagnosing-bugs perf branch: "establish a baseline measurement... then bisect. Measure first, fix second." Matt has nothing on interpreting numbers. pstack is clearly stronger.

### Delegation group

**22. guard-the-context-window**
- Desc: context filling up (large outputs, long files, repeated reads, fan-out planning). Route bulk to subagents and keep summaries in the main thread.
- Rule: (description) do not pull raw payloads into the main thread. Body: "Size phases and cap scope."
- Apply: limit files per phase, set turn budgets, account for mechanism costs. Most-referenced delegation principle (8 playbooks + benny automations).
- Matt: **agrees, Matt is richer.** writing-for-agents "context load" vs "cognitive load". implement-spec "Start every subagent with a fresh context window" and "Communicate primarily through **context pointers**". grilling dispatches a subagent for facts. to-tickets sizes slices to one context window. Matt's version is better developed. pstack's body is a stub.

**23. never-block-on-the-human**
- Desc: tempted to ask "should I do X?" on reversible work.
- Rule: "Proceed, then present." "Do X, explain why."
- Apply: irreversible actions (force-push, deleting prod data, external messages) still need confirmation. Reversible work proceeds. "Product direction comes from the human." poteto-mode adds a classifier: if an experiment or observation can settle the answer, it is not the human's to answer, so prototype instead of asking.
- Matt: **direct conflict with several Matt skills.** grilling: "The _decisions_ are the user's: put each to them and wait." tdd: "Before writing any test, write down the seams under test and **confirm them with the user**." improve-codebase-architecture ends by asking which candidate to explore. **Agreement:** diagnosing-bugs "Don't block on it; proceed with your ranking if the user is AFK". grilling "Finding _facts_ is your job, never the user's" (the same fact/decision split as poteto-mode's classifier). wayfinder HITL vs AFK tickets. The user's CLAUDE.md already resolves this for grilling ("Decide" vs "Ask"), in pstack's direction. Note also that the user's safety rules require confirmation for sends, deletes, and the like, which matches pstack's irreversible list.

### Meta

**24. encode-lessons-in-structure**
- Desc: you catch yourself writing the same instruction a second time, or notice a recurring correction. Encode it as a lint, metadata flag, runtime check, or script instead of more text.
- Rule: (description) structure over prose. Body: if it needs judgment, "make the instruction more prominent and add an example of the failure mode." Corollary: "If the fix is structural, only use the structural fix. The instruction is the symptom."
- Apply: triggered by a repeated correction. Used by reflect, figure-it-out, show-me-your-work, and the authoring and multi-phase playbooks. `/correct` applies it repo-wide.
- Matt: **strong agreement.** retro: a mechanical violation "gets a deterministic check, full stop... Default to building the check over writing the rule. Reserve `CODING_STANDARDS.md` for genuine **judgement calls**." Also setup-pre-commit and git-guardrails. **Mild tension:** pstack's fallback "add an example of the failure mode" versus Matt's Negation lever ("steering by prohibition drags the forbidden behaviour into context... Prompt the **positive**"). Matt would pair the failure example with the positive target.

## 2. Clusters and duplicates

My clusters cut across pstack's own groups (core, architecture, verification, delegation, meta):

| Cluster | Principles |
|---|---|
| **Scope and simplicity** (how much to build) | laziness-protocol, subtract-before-you-add, minimize-reader-load, experience-first |
| **Design and structure** (what shape) | foundational-thinking, model-the-domain, type-system-discipline, boundary-discipline, redesign-from-first-principles, exhaust-the-design-space |
| **Change management** (how to move from A to B) | outcome-oriented-execution, migrate-callers-then-delete-legacy-apis, sequence-verifiable-units |
| **Robustness under concurrency and failure** | make-operations-idempotent, separate-before-serializing-shared-state |
| **Verification and evidence** | prove-it-works, test-behavior-not-implementation, explain-the-number, build-the-lever |
| **Debugging** | fix-root-causes, attack-the-premise |
| **Agent operations** | guard-the-context-window, never-block-on-the-human, encode-lessons-in-structure |

**Duplicates and near-duplicates among the 24:**
- **laziness-protocol ≈ subtract-before-you-add**, and foundational-thinking repeats it ("Subtraction comes before scaffolding. Remove dead code first"). Three places say "delete first, add minimally". Strongest merge candidate. Subtract adds *sequencing*. Laziness adds *diff size*. They could become one "subtract-first, smallest diff" principle.
- **outcome-oriented-execution ≈ migrate-callers-then-delete-legacy-apis.** Both say no compatibility layers and converge on the end state. Migrate-callers is the internal-API special case. Fold it in as a section.
- **foundational-thinking's concurrency corollary = separate-before-serializing-shared-state** in one line ("If not 'nothing', isolate"). Drop the corollary.
- **model-the-domain ≈ type-system-discipline ≈ foundational-thinking "data structures first".** "Make invalid states unrepresentable" appears in both model-the-domain and type-system-discipline. Model-the-domain is language-agnostic structure. Type-system is compiler enforcement. These are distinct but overlap heavily, and foundational-thinking's data-first paragraph adds nothing either one lacks.
- **type-system-discipline ≈ boundary-discipline** on "parse external data at boundaries" (they cross-link explicitly).
- **"Script the check" appears three times:** prove-it-works ("Script the check when you can"), build-the-lever ("a rerunnable check for verification"), and sequence-verifiable-units. Each points at the others. This one is tolerable because each file says which part it owns.
- **experience-first "Prototype before committing" ≈ exhaust-the-design-space.**
- **foundational-thinking "Test behavior and edge cases, not line counts"** is a one-line copy of test-behavior-not-implementation.
- **minimize-reader-load ↔ guard-the-context-window**, an explicit analog ("the human analog"). Not a duplicate.
- The explicitly distinguished pairs are fine: attack-the-premise vs redesign-from-first-principles, attack-the-premise vs fix-root-causes, explain-the-number vs prove-it-works, build-the-lever vs encode-lessons-in-structure. pstack is careful to say how near-neighbours differ, and a merge should keep those "Distinct from X" lines.

Net: 24 could become about 18 with no loss (merge laziness+subtract, fold migrate-callers into outcome-oriented, strip foundational-thinking down to scaffold-first and option value).

## 3. Craft skills

### 3.1 no-comments
- **Purpose:** strip comments from a diff, using a dedicated adversarial subagent (`agents/comment-sicko.md`, "A deranged comment-hater that savors deletion").
- **Workflow:** (1) spawn `comment-sicko` on the scope (caller files, or the diff vs `main`). (2) Audit its report. Reject edits to app code, scope escapes, and misstated `MUST KILL`s. Check thin `IMPORTANT` or `do not remove` claims with `/how` or `/why`. If a kill is ambiguous, don't restore. If a keep is ambiguous, delete. Rerun once on a rejected report, then fail. (3) Fix trivial flags directly, or run `/architect` once for a shape. (4) Smallest in-scope root-cause fix, "Never bolt on symptom guards". (5) Constraint comments ("do not remove", "talk to X") become an offered type, runtime, test, or lint encoding with approval, then the comment is deleted. (6) Report counts.
- **Artifacts:** a diff with comments removed, `MUST KILL` refactor flags, encoding offers.
- **Distinctive:** the keep-list is narrow (license, external-dependency quirks, `prettier-ignore`, public API docs, issue links). "A long justification without a proven keep-list exception is a confession." A workaround comment becomes a refactor target, so this applies fix-root-causes and encode-lessons-in-structure to comments.
- **Weaknesses:** very dense, hard-to-parse prose in step 2. Hard dependency on the Cursor `Task` subagent_type, `/architect`, `/how`, `/why`, and poteto-mode's subagent section. The persona prompt is theatrical. Aggressive defaults may delete useful "why" comments. Conflicts with the user's ponytail `ponytail:` comment convention (deliberate-shortcut markers would be killed).
- **Matt equivalent:** none. Nearest is writing-for-agents' example "write one-line comments" and the code-review Standards axis. Unique to pstack.

### 3.2 unslop
- **Purpose:** cut AI tells from any prose. poteto-mode applies it to every prose surface, including the reply.
- **Workflow:** scan against a numbered catalog (rules 3–33, with gaps at 1, 2, 4, 6, 21: "Rule numbers are stable ids that other skills cite. A removed rule leaves a gap."; poteto-mode cites "unslop rule 14"), then rewrite while keeping meaning and tone.
- **Catalog:** content (-ing phrases, vague attributions), language (AI vocabulary list, "serves as", "not just X but Y", rule of three, synonym cycling, false ranges), style (no em dashes at all, colon and bold overuse, inline-header lists, title case, emojis, curly quotes), chatbot and sycophancy phrases, filler and hedging, abstract metaphor nouns (substrate, wedge, ratchet, north star...), and plain speech (name the mechanism, not a feeling, active voice, cut adverbs, plain words, no mannered prose, **no over-compression**).
- **Distinctive:** rule 27's portability test ("if the sentence could appear unchanged in another project's docs, it says nothing"). Rule 33 bans telegraphic over-compression, which pushes against caveman-style terseness. Stable rule IDs.
- **Weaknesses:** a pattern list without a process, with no completion criterion. Almost entirely prohibitions. Some rules are taste stated as absolutes (no em dashes, no parentheses as separators). Overlaps heavily with technical-writing's top rules and Global English.

### 3.3 technical-writing
- **Purpose:** a layered standard for docs, RFCs, READMEs, PR descriptions, and commit messages.
- **Workflow:** three rules sit above four layers. The rules: cut words that do no work, use the short word, and "When a rule makes a sentence worse, fix the sentence another way or leave it alone". The layers: (1) pick the mode with **Diátaxis** (tutorial, how-to, reference, explanation), one doc per mode; (2) **Google developer style** sentences; (3) **STE** (one instruction per sentence, about 20/25-word limits, the warning before the step); (4) **Global English** (modifier placement, no noun stacks, unambiguous pronouns, no semicolons, slashes, or "(s)"). Then voice: apply unslop, keep a PR body readable in under a minute, use real paths, and make counts true at the commit with the command that regenerates them. A worked before/after example.
- **Distinctive:** "The codebase is the word list". Write the real symbol or flag. "Vary the rhythm" guards against the clipped machine voice that rule-following produces. New jargon offenders go to unslop's rule 26 by proposal, not by edit (single source of truth).
- **Weaknesses:** long, and it applies all four layers to every doc. Written for human-facing docs. It says nothing about agent-facing docs (skills, AGENTS.md); poteto-mode sends those to Cursor's built-in `create-skill`.

### 3.4 unslop + technical-writing vs Matt writing-for-agents
They target different audiences. That is the main finding.
- **Matt writing-for-agents** covers documents an *agent* consumes: context pointers (descriptions), context load vs cognitive load, the information hierarchy and progressive disclosure, co-location, sprawl, completion criteria (clarity plus demand, premature completion), when to split, **leading words**, **negation** ("Prompt the **positive**"), and pruning (single source of truth, environment-as-cache, sediment, no-ops). Plus SKILL-MECHANICS (model vs user invocation, router skills). Nothing about sentence-level style or AI tells.
- **pstack** covers prose a *human* reads, at sentence level and below, plus document mode (Diátaxis). Nothing about how an agent attends to a document.
- **Stronger where:** Matt is stronger on structure, loading, and variance, which are what make a skill behave the same on every run. pstack is stronger on sentence clarity, slop detection, and doc-type discipline.
- **Conflicts:** (a) Matt's negation lever vs unslop, which is almost all "don't" rules. For an agent that runs unslop as a style guide, Matt predicts that listing "delve, tapestry, testament" primes them. For a *review* pass the list is fine, because detection needs the pattern. Recommendation: keep unslop's catalog as review-time reference, and phrase any always-loaded or writing-time guidance positively. (b) pstack technical-writing says "Skip idioms... metaphors". Matt *wants* pretrained leading words (_tracer bullets_, _fog of war_, _tight_). In agent docs a leading word is not slop. unslop rule 26 and rule 32 would flag some of them ("ratchet", "harness as a metaphor"). A merge must scope rules 26 and 32 to human prose, or exempt defined leading words. (c) Matt's own prose style (semicolons, colons as connectors) breaks technical-writing's Global English and unslop rule 14.
- **Merged version:** three pieces. **writing-for-agents** (Matt, as is) for agent-facing docs. **technical-writing** (pstack) for human-facing docs, with Diátaxis. **unslop** as the shared sentence-level review catalog both call last, rephrased positively where it is loaded at writing time, with an explicit leading-word exemption. Keep pstack's stable rule IDs and the "propose, don't edit" route for new offenders. Bring Matt's completion-criterion idea into unslop ("done when every numbered rule has been checked against every paragraph") so it has a clear end.
- Note for this repo: the user's global CLAUDE.md already runs a `writing-files` skill as its prose standard. The merge should decide how writing-files relates to these three.

### 3.5 tdd: pstack vs Matt
- **pstack tdd = bug-fix regression TDD, opt-in.** Description: use only when explicitly asked, or when "the bug has an obvious cheap local test target". Workflow: understand the bug → narrowest existing test seam → failing test → run it and confirm it fails *for the intended reason* → smallest fix → rerun. Fallback when a test is impractical: "the closest executable regression check" (a script, repro command, browser automation, log assertion). "Prefer no new test over a bad test." Guardrails: don't bend tests to fit a wrong implementation, don't weaken assertions, land the focused test before sibling coverage, make flaky tests deterministic. The final response reports evidence (the failing-before and passing-after runs, or why there was no failing-before).
- **Matt tdd = general red→green reference for features and bugs.** A good test equals behavior through the public interface. Seams, with "**Test only at pre-agreed seams**" confirmed with the user. Anti-patterns: implementation-coupled, tautological, horizontal slicing. Loop rules: red before green, one slice at a time, "**Refactoring is not part of the loop**" (it moves to code-review). Plus tests.md (good and bad examples) and mocking.md (mock only at system boundaries, DI, SDK-style interfaces). Reads GLOSSARY.md for test names. Links to codebase-design.
- **Stronger where:** Matt is stronger on *what a good test is* (examples, mocking guidance, the tautology anti-pattern, vertical slicing against horizontal) and covers feature work. pstack is stronger on *pragmatics and evidence*: when to skip, the "fails for the intended reason" check, a fallback ladder, an evidence-based final report, and guardrails against weakening tests. Matt's diagnosing-bugs Phase 5 already holds pstack's "correct seam or note its absence" idea for bugs.
- **Conflicts:** Matt confirms seams with the user, while pstack and poteto-mode proceed. Matt's always-on description vs pstack's opt-in. Neither cross-links its test-quality principle: pstack tdd never cites `principle-test-behavior-not-implementation`, which is a missed link.
- **Merged version:** Matt's skill as the base (seams, anti-patterns, examples, vertical slices, refactor out of the loop). Add pstack's "confirm it fails for the intended reason", the impractical-test fallback, "Prefer no new test over a bad test", the guardrails, and the evidence-report contract. Replace Matt's seam-confirmation gate with "propose seams, proceed unless the user is present and objects" (never-block). Embed pstack's two-edit test (break behavior / change internals) as the definition of a good test, and resolve the DB read-back disagreement.

### 3.6 teach: pstack vs Matt
- **pstack teach = one-shot code explainer.** It explains "what a thing is, how it works, and why", built on the `how` and `why` skills (run in parallel, with `why` kept narrow by default, its hedges kept verbatim: "its hedges are findings, not style"). Steps: pick the few takeaways from why the person is asking. Open with a plain definition, then tie it to the case. Smallest complete answer first, then stop. Conversation, not lecture: "No quizzes. No pacing theater." No framing labels ("the key insight", "TL;DR"). Build diagrams up one part at a time, never one all-at-once diagram. Use generated whiteboard images for spatial ideas. All prose goes through unslop, with a target-density example sentence. The reply is the explanation itself, never a report about it.
- **Matt teach = multi-session learning workspace for any topic** (programming, yoga, physics). Stateful files: `MISSION.md`, `RESOURCES.md`, `learning-records/0001-*.md` (ADR-like), `lessons/0001-*.html` (Tufte-beautiful, short, one tangible win each), `reference/*.html`, `assets/` (reusable components, a shared stylesheet first), `NOTES.md`. Pedagogy: knowledge, skills, and wisdom. Fluency vs storage strength. Retrieval practice, spacing, interleaving. Zone of proximal development read from learning records. Quizzes with equal-length answers. "Never trust your parametric knowledge", so it cites high-trust sources. For wisdom it sends the user to communities.
- **Stronger where:** these are different products under one name. Matt is far stronger as a *curriculum* (learning science, persistence, mission grounding, spaced retrieval). pstack is far stronger as an *explanation* of a codebase or change (grounded in code through how and why, explicit about confidence, strict on prose and diagram craft).
- **Direct conflict:** pstack bans quizzes and asking the person to say it back. Matt is built on retrieval practice and quizzes. Both are right for their use case.
- **Merged version:** keep two skills and rename one, e.g. `explain` or `teach-code` (pstack) and `teach` or `course` (Matt). Cross-pollinate. Matt's lessons should adopt pstack's diagram build-up rule, the "plain definition first" opening, and the ban on framing labels. pstack's explainer could borrow Matt's "read GLOSSARY.md" and an optional "want a lesson on this?" hand-off into the Matt workspace when the person wants durable learning.

### 3.7 typescript-best-practices (+ patterns.md)
- **Purpose:** grounds type-system-discipline in TS syntax. The frontmatter has `paths: ["**/*.ts","**/*.tsx"]` for auto-attach, even with disable-model-invocation.
- **Content:** a 16-row rule table. Discriminated unions with `kind`. Branded types (`& { readonly __brand: "X" }`, minted only by a verifying guard, "never from `as`"). Constructive modeling (`[T, ...T[]]`, `[T,T][]`, start+duration). "Simplest total type" (strengthen only where the loose type forces `!`, a cast, or a should-never-happen throw). `unknown` over `any`. Schemas before guards (`z.infer`, but "Do not add a new schema dependency for one guard"). No `as`. A narrowing hierarchy. Honest type guards ("A lying guard is worse than `as`"). Exhaustiveness via `const _exhaustive: never`. `satisfies`. Boundary validation. `Pick`/`Omit`/`ReturnType` before new interfaces. Object args except on hot paths. "Don't mock what you can run". Structured telemetry with no `console.log`. patterns.md gives a do/don't example for each, plus `z.ZodType<User>` annotation so the validator can't prove less than the type.
- **Distinctive:** "Simplest total type" restrains over-typing. Very concrete and high quality.
- **Weaknesses:** a few rules are house style (object args, telemetry) rather than type discipline. "Every `as` is a runtime crash waiting" overstates. It assumes zod in its examples.
- **Matt equivalent:** none as a skill (migrate-to-shoehorn covers test `as` only, setup-ts-deep-modules covers dependency-cruiser boundaries). Take it whole. Its "Real tests" row agrees with Matt's mocking.md.

## 4. How principles are loaded and used

- **Primary loader: poteto-mode.** Its `## Principles` section is an inline index of all 24 (name, trigger, one-line rule), grouped Core, Architecture, Verification, Delegation, Meta. Instruction: "Read the leaf skill in full for any principle you apply." The leaf path comes from the title in kebab case (`principle-<title>`). Guide 08: "/poteto-mode reads their index at the start of every multi-step task." `poteto-agent` (the delegate wrapper) reads poteto-mode in full, so delegates get the index too. The README warns that a `generalPurpose` substitute "skips that read and drifts".
- poteto-mode also hard-wires one principle into a non-negotiable: "Any code → name the data shape first... per **principle-model-the-domain**".
- **Not always-on**, and they cannot be model-invoked (`disable-model-invocation: true`). The user can type `/principle-<name>`, but the design intent is that the user steers by name ("apply prove it works").
- **Cross-references from skills and playbooks** (excluding the poteto-mode index, README, guide 08, and each principle's own file):

| Principle | Referenced by |
|---|---|
| attack-the-premise | **nothing** |
| boundary-discipline | architect/runner-prompt, type-system-discipline, typescript-best-practices (+patterns) |
| build-the-lever | guide 06, playbooks hillclimb + worktree-cleanup, attack-the-premise, sequence-verifiable-units |
| encode-lessons-in-structure | architect/runner-prompt, figure-it-out, playbooks authoring-a-skill + multi-phase-plan + worktree-cleanup, build-the-lever, type-system-discipline, reflect, show-me-your-work |
| exhaust-the-design-space | architect, playbooks/prototype |
| experience-first | **nothing** |
| explain-the-number | guide 06 only (and benchmark-checklist implements it without naming it) |
| fix-root-causes | benny automations (reproduce-and-fix, setup), architect, no-comments, attack-the-premise |
| foundational-thinking | architect, figure-it-out, playbooks/refactoring |
| guard-the-context-window | benny ×2, playbooks hillclimb + multi-phase-plan + runtime-forensics + session-pickup + trace-forensics + worktree-cleanup, minimize-reader-load |
| laziness-protocol | figure-it-out, playbooks hillclimb + refactoring, attack-the-premise, build-the-lever |
| make-operations-idempotent | architect/runner-prompt only |
| migrate-callers-then-delete-legacy-apis | playbooks/refactoring only |
| minimize-reader-load | benny ×2, architect/runner-prompt, playbooks/refactoring |
| model-the-domain | poteto-mode non-negotiable, playbooks feature + refactoring |
| never-block-on-the-human | figure-it-out, playbooks/multi-phase-plan |
| outcome-oriented-execution | architect only |
| prove-it-works | benny ×2, guide 06, arena, figure-it-out, playbooks hillclimb + multi-phase-plan + refactoring + session-pickup + worktree-cleanup, build-the-lever, explain-the-number, sequence-verifiable-units, poteto-help |
| redesign-from-first-principles | arena, no-comments, playbooks/refactoring, attack-the-premise |
| separate-before-serializing-shared-state | benny ×2, architect/runner-prompt, arena, figure-it-out, playbooks feature + hillclimb + visual-parity |
| sequence-verifiable-units | benny ×2, figure-it-out, playbooks autonomous-run + bug-fix + feature + hillclimb + multi-phase-plan + perf-issue + refactoring, poteto-mode |
| subtract-before-you-add | architect, playbooks/refactoring |
| test-behavior-not-implementation | **nothing**. Not even the `tdd` skill cites it |
| type-system-discipline | typescript-best-practices only |

- **Orphans (reachable only through the poteto-mode index):** attack-the-premise, experience-first, test-behavior-not-implementation. Explain-the-number is nearly an orphan (one guide page). Weakly linked (one referrer): make-operations-idempotent, migrate-callers, outcome-oriented-execution, type-system-discipline.
- **Hubs:** prove-it-works, sequence-verifiable-units, guard-the-context-window, separate-before-serializing-shared-state, encode-lessons-in-structure.
- **Craft-skill wiring:** poteto-mode triggers unslop ("Any prose surface, your reply to the user included"), technical-writing (docs, PRs, commits), no-comments ("Before review"), and benchmark-checklist. tdd is reached from the bug-fix playbook and benny. teach is reached only from docs and poteto-help, never from poteto-mode. typescript-best-practices is reached through type-system-discipline and its `paths` glob.

## 5. Merge recommendations (short)

1. Keep pstack's principles as **named leading words** and keep the citation contract ("name the decision it changed"). Matt has nothing like it, and it fits Matt's leading-word theory.
2. Fold each description's rule back into its body for the five stubs. Collapse the duplicates (§2) to about 18.
3. Adopt Matt's codebase-design vocabulary (seam, interface, depth). Rewrite boundary-discipline and minimize-reader-load to use it, and add the locality caveat to "extract a pure function".
4. Rename to avoid collisions: pstack `model-the-domain` vs Matt `domain-modeling`, and pstack `teach` vs Matt `teach`.
5. Resolve never-block vs Matt's "confirm with the user" gates (tdd seams, grilling, improve-codebase-architecture) with poteto-mode's fact-vs-decision classifier, which Matt's grilling already states in its own words.
6. Wire the orphans: tdd should cite test-behavior-not-implementation, diagnosing-bugs should cite fix-root-causes and attack-the-premise, and prototype and design-it-twice should cite exhaust-the-design-space.
7. no-comments must exempt `ponytail:` markers if the user keeps ponytail.
