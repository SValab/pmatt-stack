---
name: create-formal-verification-skill
description: "Formally verify the code where a bug costs the most and tests reach the least, and leave a project-local skill that rechecks it."
disable-model-invocation: true
---

# Create a formal verification skill

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

A test checks the cases that someone thought to write. Formal verification checks every case in a stated scope: every order of steps in a model, every input up to a bound, or every input. This skill finds the part of the repo where that matters most, verifies one property of it, and leaves a project-local skill that lets the next agent check a change against that property. Write that skill for an agent who reads it cold, mid-change, and has never seen your work. The user must be able to trust the result and act on it without learning the verification language.

## Toolchain

The tool you pick sets the toolchain. Before the first run, tell the user which toolchain you will use and what this machine lacks.

- **TLA+ through the `statechart` skill:** Node 22.18+ (or Bun 1.1.5+ or Deno 2+), Java 11+, and TLC (`tla2tools.jar`). If mise is installed, it installs Java and TLC on the first run. On Windows, Git Bash or PowerShell with a Windows build of Node runs `statechart` and the rest of this skill.
- **Any other verifier:** the version the repo pins, or the newest release you can install. Record the version in the generated skill.

## Choose the target from the code

Answer from the codebase, and ask the user only what you cannot observe. If the user named an area or a bug, start there.

A good target is a promise the code makes, where a break harms users and tests rarely reach the case that breaks it. Choose the strongest such target in the repo, not the one that is easiest to verify.

## Let the question choose the tool

Pick the tool that answers the question at the lowest cost: a model checker, a proof assistant, an SMT-backed verifier, or another tool. Whether events can happen in a bad order usually suits a model checker over a small model of the design, and TLA+ is the default for that in any language. Whether the code itself behaves for every input, as with memory safety, overflow, or a data-structure invariant, usually suits a verifier that runs on the code. If no verifier runs on this language, say so, and test the real code with generated inputs, not a hand model of the function. A property that must hold at every size, where a bound is not enough, can need a proof. Prefer a tool that the repo's developers can install and run, and tell the user why you chose it.

## What makes it good

- **True to the code.** Every part of the model or proof points to code that a reviewer can open. What the verification treats as one indivisible step is one indivisible step in the code. Names come from this repo.
- **Able to fail.** A check that you have never seen fail proves nothing. Show each property failing on a broken variant of the code it guards, such as a removed check or a reordered step.
- **Findings stay findings.** When the current code breaks the property, report it with the counterexample in the code's terms. Do not weaken the property or the model until it passes, and do not change product code unless the user asks.
- **Honest about scope.** Say what is verified, under which bounds and assumptions, and what is left out. A pass covers the model or the bound, not the whole system.
- **Readable without the tool.** State the property and the harm in one plain sentence each. Tell a counterexample as a short sequence of steps in the code's words.
- **Small first.** The smallest scope that can show the bug finds most bugs. Start each constant at 2, and raise one to 3 only when a property needs it. Before you add a config, estimate its state count. For safety properties, put interchangeable ids in a symmetry set: ids that no definition tells apart, such as two builds or two workers. Check liveness properties without symmetry, because symmetry is unsound for liveness. State each reduction in the generated skill.
- **Two tiers.** Give every config a tier. A `merge` config finishes cold in under two minutes on the cores it declares. Every other config is `deep`. Each property and each broken variant has at least one `merge` config that can fail it. By default, the check command runs the `merge` tier. With `--deep`, it runs every config. Build agents run the `merge` tier on each relevant change. The `deep` tier runs once per spec. It also runs before a PR is marked ready when a model file changed since the last `deep` pass.
- **Cheap to rerun.** One check command runs every config of the tier it was asked for, and every broken variant that shows a property can fail, on a reproducible tool version. It caches each verdict under a hash of the run's exact inputs: the run's name, the model or harness files, the run's config, the checker and its version, and the scripts it calls. For the variants run, the config is every config and the variant list. The cache lives in `$(git rev-parse --git-common-dir)/formal-cache`, where every worktree shares it, and never stores an error. An unchanged model then costs one cache read per run, so the next agent runs the check on every relevant change.
- **Kept in step with the code.** Record which files and functions each check covers, and the commit at which you last confirmed that the verification describes them. When the covered code changes after that commit, the next agent can see that the verification needs another look.

## Generate the verify skill

Write a project-local skill at `.claude/skills/formal-<area>/SKILL.md` (the name keeps it apart from the project's `verify-<app>` skill), with frontmatter that names the area and says when to use it. Without frontmatter, the skill never registers. From the skill alone, the next agent must be able to tell whether a change touches the verified code, run the check, tell a real bug from a modeling error, and update the verification when a change is intended. Put the coverage record in the skill. Put each check's sync commit in a `confirmed.txt` file beside the skill, as one `<check> <commit>` line per check, and let only `--confirm` write that file. A ticket's edits to the skill's prose then never conflict with a sync line. Tell the next agent to move the sync commit forward only after it confirms that the verification describes the code at the new commit. Give the check command a `--confirm` flag that runs the `merge` tier. After that run, `--confirm` moves a check's sync commit to HEAD only when no run errored and a covered file or a model file changed since the old sync commit. When `HEAVY_GATE` names a module that exports `takeSlot`, as in an `implement-spec` run, the command calls `takeSlot({ cores, label })` before each run the cache cannot answer. Set `cores` to the run's worker count. Pick a worker count that leaves room for one test suite beside the run, such as half the machine's cores. Tell the next agent to leave the sync commit alone on parallel branches that merge into one branch, such as an `implement-spec` run's ticket branches. Branches that each move it conflict with one another at every merge, so the branch they merge into moves it once after each merge. The build skills `implement`, `implement-spec`, `implement-tickets-sequentially`, and `pmatt-mode` run the check after every change whose diff names a file in the coverage record. List each covered file as the repo-relative path that `git diff --name-only` prints, so that the build skills can match it against the diff. A repo with `docs/agents/workspace.md` is a hub. In a hub, write the skill in the hub's `.claude/skills/` and put the code repo's name before each path and each sync commit. Use this repo's real commands, paths, and nouns, and leave no placeholders.

If the check is a TLA+ model, tell the next agent to read every result with the `statechart` skill, called with the Skill tool. It shows each invariant violation the checker finds as its shortest path in plain words. When the check passes, `statechart` draws a chart of how the system moves between states. Refer to `statechart` by name in the skill. `statechart`'s file paths change between machines, so have the check command read the path of `statechart.ts` from a `STATECHART` environment variable, and copy no path into the skill or its scripts. `statechart`'s options can change between releases, so put a hash of `statechart`'s scripts in the cache key. A run that fails on a changed option is then an error, which the cache never stores.

## Prove it before you hand off

Follow the generated skill once, as the next agent would, on a scratch change that breaks the property in the real code. It must catch the break. Then drop the scratch change and confirm that the check is back where it started: passing, or failing only on the findings you will report. A verify skill that was never run is a draft. If the skill misses the break or a step does not run, fix the skill or the verification, not the scratch change.

## Hand off

Tell the user what you verified, which tool you used and why, the bounds, each tier's cold run time, what the check found in plain words, how to run it, and what it does not cover. Suggest a second target only if you found a close one. Point the user at `/pmatt-stack:maintain-formal-verification-skill` for bringing the verification back in line after changes that did not recheck it.
