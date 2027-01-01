---
name: code-review
description: "Two-axis review of the changes since a fixed point: Standards (the repo's documented coding standards) and Spec (what the originating issue or spec asked for). Use when the user wants a branch, a PR, or work in progress reviewed, or asks to review since a commit, branch, or tag."
---

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

Every step below that asks, waits for, or confirms with the user follows the headless rule in **pmatt-rules**: in a headless run, return the question to the caller and stop.

Two-axis review of the changes since a fixed point the user supplies:

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating issue / spec?

The issue tracker should have been provided to you. If not, tell the user to run `/pmatt-stack:setup-pmatt-stack`.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

The diff is `git diff --merge-base <fixed-point>` plus the untracked files (`git ls-files --others --exclude-standard`), so uncommitted work is reviewed too. List the commits with `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here, not inside two parallel sub-agents.

When the session's repo has `docs/agents/workspace.md`, that repo is a hub, and the code under review sits in a worktree of a code repo. In that case, run every git command with `git -C <worktree>`. In step 2, take the spec from the hub's tracker. In step 3, search both the hub and the code repo for standards.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. Issue references in the commit messages (`#123`, `Closes #45`, GitLab `!67`, etc.), fetched via the workflow in the tracker doc.
2. A path the user passed as an argument.
3. A spec file under `docs/`, `specs/`, or `.scratch/` matching the branch name or feature.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

### 3. Identify the standards sources

Search the repo for every file that documents how code should be written. When `CODING_STANDARDS.md` or `CONTRIBUTING.md` exists, it must be on the list.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below: a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins. Where it endorses something the baseline would flag, suppress the smell. A name or shape the spec states exactly, such as a required test name, wins too.
- **Never blocking.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation or a spec bug. Skip anything tooling already enforces.

Every finding on either axis gets one of the five kinds in the `garden-within-the-diff` principle: blocking, garden, spec bug, spec gap, or follow-up. Call the Skill tool with `pmatt-stack:principles` and read `garden-within-the-diff.md` now, because the implementer reads the same limits. Sort each Standards finding this way:

- A breach of a documented standard is blocking. When `CODING_STANDARDS.md` has a `## Test plan`, a test at a seam the plan does not give for its behaviour, and a second test of a behaviour an existing test already covers, are breaches.
- A finding that asks for a test names the break it would catch: a concrete edit to the diff's code that every current test still passes. A finding with no such break is dropped, because a test for a case that cannot happen adds suite minutes and catches nothing.
- A baseline smell inside the diff's area whose fix is one of the allowed kinds is garden.
- Any other smell is a follow-up, even in code the spec changed. A follow-up that fails the filing bar stays in the report, unfiled.

Each smell reads *what it is* → *how to fix*; match it against the diff:

- **Mysterious Name**: a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code**: the same logic shape appears three or more times across the change and the code it touches. By the rule of three, two copies are a note, not a finding. → extract the shared shape, call it from every copy.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession**: a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change**: one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

When the test plan names a Mutation run, run it on the diff's changed lines now. Each mutant that survives on a line the diff added is a blocking finding for the Standards axis, unless the mutant changes no behaviour a caller can see.

When `docs/agents/scope.md` exists, read it. This file, the scope record, names who uses the project, how many processes run it, where it runs, and what is out of scope. Drop from the report any finding about a case that the scope record rules out.

### 4. Spawn both sub-agents in parallel

Spawn both sub-agents together, in the foreground, with the Agent tool's default type and a fresh context window, so neither axis pollutes the other. Each prompt includes:

- The `git diff` and `git ls-files` commands from step 1, and the commit list.
- The scope record from step 3, when the repo has one.
- The absolute path of `garden-within-the-diff.md`, for the sub-agent to read in full.
- The closing lines: "Do the review yourself: call no `code-review` skill and spawn no sub-agent. Under 400 words. Call the Skill tool with `pmatt-stack:pmatt-rules` only if you write a file that people read."

**The Standards prompt** adds:

- The standards-source files from step 3, plus the smell baseline and the sorting rules from step 3, pasted in full (the sub-agent has no other access to them).
- The brief: "Report, per file or hunk where relevant, (a) every place the diff violates a documented standard, citing the standard's file and rule, (b) any baseline smell you spot, with its name and the quoted hunk, and (c) each test assertion that the diff removes, loosens, or skips, whether or not a report mentions it, unless the diff adds a check at least as strong, or deliberately changes the behaviour that the assertion checked. Each (c) finding is `[blocking]`. Sort every other finding by the sorting rules and the limits in `garden-within-the-diff.md`, then start the finding with its kind in brackets: `[blocking]`, `[garden]`, or `[follow-up]`."

**The Spec prompt** adds:

- The path or fetched contents of the spec, and the paths of the spec's other tickets when it has them.
- The implementer's report, when the caller gives one. When the report has a `Slices:` list, also give the absolute path of [`implementer.md`](../implement-spec/references/implementer.md), and tell the sub-agent to read the section "Which tests need a proof" there.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong; (d) defects in code outside the diff that `git blame` or `git log -L` shows another ticket of this spec last changed; (e) places where the spec is silent or wrong about something the diff needs; (f) when the implementer's report has a strength table, each row that the old and new files do not bear out, and each assertion the diff removed that the table leaves out; (g) when the implementer's report has a `## Done` list, each item the diff does not meet; (h) when the implementer's report has a `Slices:` list, each test the diff adds that covers a key rule, as `implementer.md` defines it, is in no slice, and caught no break the report lists, each slice whose code holds more than the one behaviour it names, and each `Tidied after green` line whose code adds behaviour that no merged branch brought in. Quote the spec line for each finding. Start each finding with its kind from `garden-within-the-diff.md`: `[blocking]` for (f), (g), and (h), and for (a) to (c) when the spec puts the work in this change, `[spec-bug]` for (d) with the ticket that caused it, `[spec-gap]` for (e), and `[follow-up]` for anything the spec puts outside this change."

If the spec is missing, skip the Spec sub-agent and note this in the final report.

### 5. Aggregate

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned, each finding keeping its kind label. Do not merge or rerank findings across axes: code can follow every standard and build the wrong thing, or build the right thing against the conventions, and one axis must not mask the other.

End with a one-line summary: the count of each kind per axis, and the worst issue within each axis, if any.
