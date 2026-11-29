---
name: diagnosing-bugs
description: Diagnosis loop for hard bugs and performance regressions. Use when the user says "diagnose"/"debug this", reports something broken/throwing/failing/slow, when you are about to call a failure flaky or intermittent, or when a run, guard, or proof fails the same way twice and the cause is unconfirmed.
---

# Diagnosing Bugs

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

A discipline for hard bugs. Skip phases only when explicitly justified.

Every step below that asks, waits for, or confirms with the user follows the headless rule in **pmatt-rules**: in a headless run, return the question to the caller and stop.

When exploring the codebase, read `GLOSSARY.md` (if it exists) to get a clear mental model of the relevant modules, and check ADRs in the area you're touching.

## Redact

This skill has you show commands, outputs and captured artifacts. **Redact every secret first**: write `<REDACTED>` in its place. Build loops against env vars, so the credential stays in the environment rather than in what you show. Captured artifacts carry auth headers: quote only the lines that carry the signal.

If the redacted output is not enough to diagnose the bug, say so and ask the user.

## Phase 1: Build a feedback loop

**This is the skill.** Everything else is mechanical. If you have a **tight** pass/fail signal for the bug (one that goes red on _this_ bug), you will find the cause; bisection, hypothesis-testing, and instrumentation all just consume it. If you don't have one, no amount of staring at code will save you.

Spend disproportionate effort here. **Be aggressive. Be creative. Refuse to give up.**

### Reproduce on the real surface first

Follow the `verify-<app>` row in **pmatt-rules** before you build a narrower loop. The loops below then narrow that reproduction, and each loop must show the symptom that the reproduction showed.

### Ways to construct one, in roughly this order

1. **Failing test** at whatever seam reaches the bug: unit, integration, e2e.
2. **Curl / HTTP script** against a running dev server.
3. **CLI invocation** with a fixture input, diffing stdout against a known-good snapshot.
4. **Headless browser script** (Playwright / Puppeteer) that drives the UI and asserts on DOM/console/network.
5. **Replay a captured trace.** Save a real network request / payload / event log to disk; replay it through the code path in isolation.
6. **Throwaway harness.** Spin up a minimal subset of the system (one service, mocked deps) that exercises the bug code path with a single function call.
7. **Property / fuzz loop.** If the bug is "sometimes wrong output", run 1000 random inputs and look for the failure mode.
8. **Bisection harness.** If the bug appeared between two known states (commit, dataset, version), automate "boot at state X, check, repeat" so you can `git bisect run` it.
9. **Differential loop.** Run the same input through old-version vs new-version (or two configs) and diff outputs.
10. **HITL bash script.** Last resort. If a human must click, drive _them_ with `scripts/hitl-loop.template.sh` so the loop is still structured. Your Bash tool has no terminal, so you cannot run the script yourself: its prompts would read end-of-file and stop it. Copy the script into `.scratch/`, edit its steps, and ask the user to run it in their own terminal with `bash <copy>`. The script writes its captured values to `hitl-result.txt` beside the copy. Read that file when the user says the run is done. In a headless run, return the request to the caller.

Build the right feedback loop, and the bug is 90% fixed.

### Tighten the loop

Treat the loop as a product. Once you have _a_ loop, **tighten** it:

- Can I make it faster? (Cache setup, skip unrelated init, narrow the test scope.)
- Can I make the signal sharper? (Assert on the specific symptom, not "didn't crash".)
- Can I make it more deterministic? (Pin time, seed RNG, isolate filesystem, freeze network.)

A 30-second flaky loop is barely better than no loop; a 2-second deterministic one is tight, a debugging superpower.

### Non-deterministic bugs

The goal is not a clean repro but a **higher reproduction rate**. Loop the trigger 100×, parallelise, add stress, narrow timing windows, inject sleeps. A 50%-flake bug is debuggable; 1% is not, so keep raising the rate until it's debuggable.

### When you genuinely cannot build a loop

Stop and say so explicitly. List what you tried. Ask the user for: (a) access to whatever environment reproduces it, (b) a redacted captured artifact (HAR file, log dump, core dump, screen recording with timestamps), or (c) permission to add temporary production instrumentation. Do **not** proceed to hypothesise without a loop.

### Completion criterion: a tight loop that goes red

Phase 1 is done when the loop is **tight** and **red-capable**: you can name **one command** (a script path, a test invocation, a curl) that you have **already run at least once** (show the invocation and its output, redacted), and that is:

- [ ] **Red-capable**: it drives the actual bug code path and asserts the **user's exact symptom**, so it can go red on this bug and green once fixed. Not "runs without erroring"; it must be able to _catch this specific bug_.
- [ ] **Deterministic**: same verdict every run (flaky bugs: a pinned, high reproduction rate, per above).
- [ ] **Fast**: seconds, not minutes.
- [ ] **Agent-runnable**: you can run it unattended; a human in the loop only via `scripts/hitl-loop.template.sh`.

If you catch yourself reading code to build a theory before this command exists, **stop: jumping straight to a hypothesis is the exact failure this skill prevents.** No red-capable command, no Phase 2.

## Phase 2: Reproduce + minimise

Run the loop. Watch it go red as the bug appears.

Confirm:

- [ ] The loop produces the failure mode the **user** described, not a different failure that happens to be nearby. Wrong bug = wrong fix.
- [ ] The failure is reproducible across multiple runs (or, for non-deterministic bugs, reproducible at a high enough rate to debug against).
- [ ] You have captured the exact symptom (error message, wrong output, slow timing) so later phases can verify the fix actually addresses it.

### Minimise

Once it's red, shrink the repro to the **smallest scenario that still goes red**. Cut inputs, callers, config, data, and steps **one at a time**, re-running the loop after each cut, and keep only what's load-bearing for the failure.

Why bother: a minimal repro shrinks the hypothesis space in Phase 3 (fewer moving parts left to suspect) and becomes the clean regression test in Phase 5.

Done when **every remaining element is load-bearing**: removing any one of them makes the loop go green.

Do not proceed until you have reproduced **and** minimised.

## Phase 3: Hypothesise

Generate **3–5 ranked hypotheses** before testing any of them. Single-hypothesis generation anchors on the first plausible idea.

Each hypothesis must be **falsifiable**: state the prediction it makes.

> Format: "If <X> is the cause, then <changing Y> will make the bug disappear / <changing Z> will make it worse."

If you cannot state the prediction, the hypothesis is a vibe: discard or sharpen it.

When the bug shows up only after a restart, rank persisted state high: config files, caches, lock files, serialized state.

**Show the ranked list to the user before testing.** They often have domain knowledge that re-ranks instantly ("we just deployed a change to #3"), or know hypotheses they've already ruled out. Cheap checkpoint, big time saver. Don't block on it; proceed with your ranking if the user is AFK. In a headless run, proceed with your ranking and put the list in your report.

## Phase 4: Instrument

Each probe must map to a specific prediction from Phase 3. **Change one variable at a time.**

Tool preference:

1. **Debugger / REPL inspection** if the env supports it. One breakpoint beats ten logs.
2. **Targeted logs** at the seams that distinguish hypotheses.
3. Never "log everything and grep".

**Tag every debug log** with a unique prefix, e.g. `[DEBUG-a4f2]`. Cleanup at the end becomes a single grep. Untagged logs survive; tagged logs die.

**Perf branch.** For performance regressions, logs are usually wrong. Instead: establish a baseline measurement (timing harness, `performance.now()`, profiler, query plan), then bisect. Measure first, fix second. For a measured slowdown that needs more than one fix, or a metric to improve over many attempts, the `perf-issue` and `hillclimb` playbooks in `pmatt-mode` hold the full method. In that case, tell the user to run `/pmatt-stack:pmatt-mode` with the task. In a headless run, return that instruction to the caller and stop.

## Phase 5: Regression test + fix

### Read the two principles on every bug

Before you write the regression test, read the `fix-root-causes` and `attack-the-premise` principles in the `principles` skill in full. Do this on every bug, including one whose cause is already plain. Do not start the test until you have read both. They govern the fix below and what to do when fixes keep failing.

### The regression test

Before the fix, write the regression test with the **tdd** skill at a correct seam: one where the test exercises the real bug pattern as it occurs at the call site.

1. Turn the minimised repro into a failing test at that seam.
2. Watch it fail. If you forced the red by mutating code or a fixture, `diff` against a pristine copy to prove the mutation landed before you trust it.

A seam that is too shallow gives false confidence: for example, a single-caller test when the bug needs several callers, or a unit test that cannot replicate the chain that triggered the bug. When no correct seam exists, write no test there. **The missing seam is itself a finding**: the codebase architecture is preventing the bug from being locked down. Fix the bug with the Phase 1 loop as its check, and state the missing seam and why in the report.

A fake is a shallow seam too. When a fake stands in for a collaborator whose return value decides the branch the test asserts, the test proves only the fake, whether it passes or a mutation turns it red. List each such fake in the report as a check left for the real surface.

### Fix the root cause

Fix the root cause per `fix-root-causes`. Ship only what the evidence justifies. An extra change that "might help" is a hypothesis, not a fix. When evidence refutes a hypothesis, revert the changes it motivated.

Keep the fix to the reported fault. A second fault you find while fixing stays in scope in two cases: the same user could still cause the reported harm through it after the fix, or the fix changes it or cannot work without it. Before you report a suspected fault, run one cheap check that confirms or refutes it, and drop the fault if the check refutes it. Report every other confirmed fault as a new item with its evidence, and leave it unfixed, even when the fix is small.

1. Apply the fix.
2. Watch the regression test pass.
3. Re-run the Phase 1 feedback loop against the original (un-minimised) scenario.

### When fixes keep failing

After **two fixes that share one premise** have failed the same check, stop fixing and apply `attack-the-premise`. If the evidence contradicts the premise, go back to Phase 3 with what the failures have in common.

## Phase 6: Cleanup

Required before declaring done:

- [ ] Original repro no longer reproduces (re-run the Phase 1 loop)
- [ ] Regression test passes (or absence of seam is documented)
- [ ] All `[DEBUG-...]` instrumentation removed (`grep` the prefix)
- [ ] Throwaway prototypes deleted (or moved to a clearly-marked debug location)
- [ ] The original repro was re-run in the same environment the user saw the bug in, through `verify-<app>` when the project has one. An inconclusive run, or a run in a different environment, is not a pass: say so
- [ ] Commits are ordered so the failing regression test lands before the fix in git history
- [ ] The hypothesis that turned out correct is stated in the commit / PR message, so the next debugger learns
- [ ] If finding the deciding fact took a long investigation, the report proposes a cheap, always-on signal that would have shown that fact at first look

Report what was broken, the root cause, the fix, and how you verified it, with the failing-then-passing loop output pasted verbatim (redacted).
