# The lead's script

`lead.mjs` does the lead's repeated work on worker machines: it sends jobs, takes them back, and merges them. Run it in any folder of the project, or in a linked worktree of one of its repos:

```bash
node <dir>/scripts/lead.mjs <spec> <command>
```

`<dir>` is the `implement-spec` skill's folder. `<spec>` is the path of the spec's folder, such as `.scratch/phase-7`, from the **project folder**, the one that holds `docs/agents/machines.md`. Every other relative path that you give the script starts at the project folder too. The paths `briefs/`, `extra/`, `issues/`, `notes/`, and `reports/` below are in `<spec>`.

Run `send`, `resume`, and `merge` as background commands. Their exit wakes you.

## Set it up once

Before the first job, write `<spec>/lead.json`. Only `goal` is required:

```json
{
  "goal": "Goal: suppliers get their invitations by email.",
  "repo": "app",
  "brief": [
    "- Worker rules: `C:/dev/shop/.scratch/phase-7/worker-rules.md`",
    "- Near command: `node <gate script> --cores 2 -- npm run test:near`",
    "- Affected command, for a fixer only, on its last commit: `node <gate script> --cores 2 -- npm run test:affected`"
  ],
  "files": [".scratch/phase-7/worker-rules.md"],
  "with": [],
  "without": []
}
```

- `goal` opens each brief.
- `repo` is a key of `repos` in the facts file `docs/agents/machines.md`. The default is `.`.
- `brief` holds the lines that every ticket's brief needs, such as the Static, Near, and Affected commands. The script adds the paths of the ticket, spec, and notes, and the branches, and gives an implementer the rules cited so far.
- `files`, `with`, and `without` go to each `machine.mjs run` as `--file`, `--with`, and `--without`. The script already sends `spec.md`, `issues/`, `notes/`, `reports/`, and the integration branch.

The integration branch comes from the `Integration branch:` line of the run log, `<spec>/run-log.md`. Each brief names this skill's folder at the lead's own path, so `pmatt-stack` must have the same path on every machine.

## Commands

| Command | What it does |
|---|---|
| `send <role> <job> <ticket> <machine>` | Writes `briefs/<job>.md`, logs the agent, and runs the job. The role is `implementer`, `fixer`, or `verifier`. For this job only, it also takes `--file`, `--with`, `--without`, and `--stuck <time>`. A fixer also takes `--simple`: see [Simple fix passes](#simple-fix-passes) |
| `resume <stopped job> <new job>` | Sends a stopped job again, to the same machine and branch |
| `take <job>` | Prints the digest of a finished job and logs its state: `done`, `blocked`, or `failed`. Fails when the job's last commit is not on the lead's branch. For an implementer's finished work, also logs the review as `review-<ticket>`. Prints a line for each test under `Tests in no slice:` that lacks a proof: act on those lines as [Get the missing proofs before the review](#get-the-missing-proofs-before-the-review) says |
| `merge <ticket>... [--passed <sha>]` | Merges the ticket branches in this order and runs `merge-ticket.mjs finish` on those that merged. Exits 3 when a branch conflicted and the rest passed. After a suite that gave no result, run the same `merge` again. Refuses while the worktree of one of these tickets, or the integration worktree, has uncommitted work |
| `note <file>` | Appends notes to files in the spec's folder. Write `<file>` with the Write tool. Each block starts with a line `@@ <path>`, such as `@@ extra/08.md`, and that file must exist |
| `close <text>` | Closes each merged ticket whose criteria are all ticked, and ends its comment with `<text>`. For the local Markdown tracker only |

- **The job's branch** is the ticket's branch. When it does not exist yet, it starts at the integration branch tip, or at `--from <ref>`.
- **On the lead's own machine**, `send` makes the worktree, runs the repo's `prepare` command from the facts file, and prints the path of the brief for the subagent that you start.
- **What only one ticket needs**, such as its shared files or its numbers, goes in `extra/<ticket>.md` before you send its implementer.
- **A review's findings** go in `extra/fix-<ticket>.md` before you send the ticket's fixer.
- **A job without a ticket**, such as a check of the running app, takes a short name in place of the ticket. Its branch is `<integration>-<name>`. Write its `briefs/<job>.md` yourself first, and each verifier's brief too.
- **A slot:** with `--needs <slot>` or `--may-use <slot>`, the brief that the script writes says that the job may use the slot. The `**App slot:**` line of a ticket does the same for its implementer. Without any of them, the brief tells the job to start no app, so write no other rule about the app in `brief` or in a file that it names. Only `--needs` makes the next `place` count it on a worker. For the lead's own machine, name the slot to `place` with `--lead <job>:<slot>`.
- **A refused job** gets the state `not sent` in the run log. Correct what the message says, and send the job again under the same name. A job that failed after it was sent needs a new name.
- **A machine with a `session`:** `send` prints the message for that session and ends. Send the message, and run `machine.mjs wait` before `take`.
- **A spec over several code repos** needs `machine.mjs` and `run-log.mjs` by hand, because `lead.json` names one repo.

Before you start a heavy command on the lead's machine, run `node <dir>/scripts/wait-memory.mjs <GB> [<minutes>]`. It exits 0 once that much memory is free, and 1 when the memory stays short for `<minutes>`, 20 by default.

## Simple fix passes

**Off until its test has passed.** `--simple` runs a fix pass that needs no judgement on a cheaper model. While `lead.json` has no `simpleFixModel`, the flag changes nothing. Set `"simpleFixModel": "sonnet"` only after a replay with this plugin's `scripts/replay.mjs` shows that the cheaper model fixes every finding, adds no real fault, and cuts the cost by 30% or more.

Add `--simple` to the fixer's `send` only when each finding, blocking or garden, is one of these:

- the wording of a text, a comment, or a doc
- a row in a file that says where each behaviour is tested
- tidying that changes no behaviour, such as a rename, a deleted duplicate, or a moved function

One finding of another kind, or a merge with conflicts, makes the whole pass an ordinary one.

## Get the missing proofs before the review

`take` reads the `Tests in no slice:` field of a report and prints a line for each test that may lack a proof, as [Which tests need a proof](implementer.md#which-tests-need-a-proof) defines one:

- `UNPROVED <test>`: the report says that the test caught no break.
- `CHECK <test>` or `CHECK the report`: the script cannot tell. Look for the break in the report.

Take the first case that fits each test that still lacks a proof:

- **It covers no key rule.** Start the review, and put the test in `extra/fix-<ticket>.md` for the fix pass. Start no fix pass for it alone.
- **Its break needs the running app.** Give the break to the next job that holds the slot, and name that job to the reviewers.
- **Your own subagent built the ticket.** Send it the lines with SendMessage, and start the review when each test has caught a break.
- **A job on a worker built the ticket.** Start the review at once, tell the reviewers which tests are known to lack a proof, and put each one in `extra/fix-<ticket>.md` beside the review's findings. One fix pass then does both.
