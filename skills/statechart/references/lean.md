# Lean 4 proofs

Chart a Lean 4 proof: which lemmas it rests on, how its proof tree splits, and where it has gaps.

## Run

Run against a `.lean` file pinned to Lean `v4.34.1`, or a standalone `.lean` file with no `lean-toolchain`:

```sh
sh "<skill dir>/scripts/statechart" FILE.lean THEOREM [--view FILE] [--tactics] [--out DIR]
```

Without a POSIX shell, call `node --disable-warning=ExperimentalWarning "<skill dir>/scripts/statechart.ts"` with the same arguments.

- `THEOREM` takes a full declaration name or a unique dotted suffix in `FILE.lean`. Unsafe declarations and non-theorem definitions exit 2.
- Point `--out` at a scratch folder such as `.scratch/statechart/<topic>/`. Without `--out`, output goes to `<short-theorem>-proof` beside `FILE.lean`. `--out DIR` must be new or empty.
- `--view FILE` applies a plain-English view module to `lemmas.mmd` and `proof.mmd`.
- `--tactics` shows raw Lean tactic lines inside `proof.mmd` boxes.
- `--config` applies only to TLA+ specs and exits 2 on `.lean` inputs.
- Toolchain lookup checks `LEAN_SYSROOT`, then `lean` and `lake` on `PATH` from the package root, then, on macOS and Linux, a pinned mise `http:lean` install for `v4.34.1`. Every resolved binary must report `v4.34.1`. Any other pin or version exits 2.
- A run on a Lake package calls `lake setup-file` in place. That call writes the gitignored `.lake/` folder and may create `lake-manifest.json`. To keep both out of the checkout, copy the Lake package into `.scratch/` first.

## Output

One run elaborates `FILE.lean` once and writes up to four files into `--out`:

- `lemmas.mmd` draws the theorem dependency `flowchart TD`, capped at 60 nodes. Each lemma leads with its docstring summary above its short name, and the legend notes `Arrows mean uses`. Solid edges cross compiler auxiliaries only. Dotted `via def` edges cross user definitions, opaques, or inductives. Thick edges trace shortest unproven paths.
- `proof.mmd` draws the proof tree `flowchart TD` when the theorem has tactic steps, capped at 40 blocks. Boxes drop type and binder preambles, drop repeated parent prefixes such as `mp.`, and translate the standard case tags (`mp`, `mpr`, `inl`, `inr`, `zero`, `succ`, `nil`, `cons`, `true`, `false`) into plain English. Without `--tactics`, boxes show claims, new local assumptions, invoked lemmas, and outcomes: `Proven`, `Unproven gap (sorry)`, `Failing step`, `Open goal`, or `Depends on unproven gap`.
- `report.md` lists the audit verdict, shortest unproven paths, full axiom list, lemma statements, and Lean diagnostics scoped to the target theorem. For each block, it lists the untruncated hypotheses, goals, and tactic scripts.
- `facts.json` stores `format: 1` JSON from `scripts/lean/Extract.lean`.

## Write a view

Put plain-English titles, claim summaries, group names, and branch descriptions in a `--view FILE` module:

- `title` is a string or `{ lemmas?: string, proof?: string }`.
- `lemma(info)` returns a plain-English string, `{ label, group?, hide? }`, `null` to hide a clean supporting lemma, or `undefined`.
- `group(info)` returns a plain-English subgraph title to replace raw module names, `null`, or `undefined`.
- `branch(info)` returns a plain-English string or `{ label, detail? }` for a proof-tree node. `info` carries stable `id` values like `"root"` and `"root.0"`, plus `goal`, `newHyps`, `tactics`, `lemmas`, `status`, `caseTag`, `rawCaseTag`, `depth`, `isRoot`, `isLeaf`, and `times`. When `times > 1` folds branches with different goals, `info.goal` is `""` and `info.newHyps` is empty.
- `caseLabel(tag, info)` returns a plain-English edge label for a split branch, or `undefined`.

The compiler enforces three soundness rules:

- A view can never hide the target theorem, a node with `sorry` or a failing step, a custom axiom, a native computation node, or a lemma that depends on an unproven gap or axiom. When a view tries, the run exits 2.
- A view can never change trust classes or turn an unproven branch green. Status classes, red or amber shapes, thick edges, and trust badges always come from Lean facts.
- When a view hides a clean supporting lemma, the compiler bridges dependency edges across it, keeps every axiom so `checkAxioms` still agrees with `Lean.collectAxioms`, and records the hidden count in the chart legend and `report.md`.

## Exit codes and trust boundary

- `0`: a closed proof that uses at most `propext`, `Classical.choice`, and `Quot.sound`.
- `1`: an audit finding: `sorry`, a failing step in the target theorem, an open goal, unchecked native code such as `native_decide` or `Lean.ofReduceBool`, or a custom axiom.
- `2`: invalid arguments, a bad `--view` export or soundness violation, an unsupported Lean pin, a `module`-header file, a missing or ambiguous theorem, or a `checkAxioms` or `checkTree` invariant failure.
- `130` or `143`: `SIGINT` or `SIGTERM` stopped the run, killed the worker, and wrote nothing.

Tactic extraction elaborates package code, so a Lean chart explains a proof. It does not replace a standalone build or an axiom verification gate.

## Show and hand off

Show `lemmas.mmd` first and `proof.mmd` as an optional drill-down, both as `mermaid` code blocks. When the operator asks for an image, render them per [render.md](render.md).

Give the operator each chart, its Mermaid text, and the command that regenerates the files into a new `--out` folder. List each unproven path and the exit verdict from `report.md`, and note any supporting lemmas hidden by `--view`.
