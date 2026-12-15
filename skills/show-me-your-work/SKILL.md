---
name: show-me-your-work
description: "Keeps a reviewable decision trail for long or unattended work: an append-only TSV log with one row per decision. Use when you start an autonomous or multi-phase run, when another skill needs an audit trail, or when the user asks you to show your work."
---

# Show me your work

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

Keep one canonical log.

## The format

A single TSV file, one row per decision. Cells stay single-line. Evidence is a pointer, not prose.

Copy `references/decision-log-template.tsv` (the header row) to start a clean log. Columns:

- **ts.** The UTC ISO 8601 time the decision was made.
- **phase.** The phase or workstream.
- **decision.** What was chosen or done, one line.
- **why.** The reason in plain words. If a principle drove it, say it plainly, not as a jargon tag.
- **evidence.** A link or path that proves it: commit SHA, PR number, `file:line`, or an artifact, trace, or screenshot path. Never a paragraph.
- **result.** The outcome or predicate state: `tests green`, `reverted`, `pixel-diff 0`, `INCONCLUSIVE`, `open`.
- **by.** The author: the id of the run or agent that wrote the row, so several runs can share one log. Empty when the writer passed no id.

A log started before the `by` column has six columns. `log.sh` keeps such a log at six columns and writes the author at the front of the evidence cell, as `by <id>; <evidence>`. A row in such a log with no `by <id>;` prefix has no recorded author.

An example, plain-spoken so a reviewer reads it at a glance.

```
ts	phase	decision	why	evidence	result	by
2026-05-24T09:02:00Z	frame	counted the work first, about 100 components and roughly 75 hours	wanted to know the size before starting a long run	commit 3a9f1c2	found 5 things to sort out before starting	lead
2026-05-24T09:40:00Z	harness	took screenshots of the old version before changing anything	so we can compare old against new and catch any visual change	scripts/snapshot.sh, baseline/	saved 120 reference screenshots	lead
2026-05-24T11:15:00Z	widget	moved the widget styles over without changing how it looks	keep the change small and the result identical	commit 7c21e0a, pixel-diff 0	looks identical, tests pass	lead
2026-05-24T12:30:00Z	widget	threw out a helper's work because its screenshots were blank	checked the real files instead of trusting its summary	worktree reset	reverted, tightened the instructions for next time	lead
```

## Logging a row

Write each entry the way you'd tell a teammate what you did. Plain words, concrete actions, no AI speak or abstract jargon (the `writing-files` standard applies to log text too).

Use the helper `scripts/log.sh [--at <time> | --call <n> --transcript <path>] [--by <id>] <logfile> <phase> <decision> <why> <evidence> <result>`. On Windows, run it from Git Bash: `bash scripts/log.sh ...`. It stamps `ts` with the current time, fills `by` from `--by` or else from the `SMYW_BY` environment variable, writes the header on first use, strips stray tabs/newlines, and prefixes any cell starting with `=`, `+`, `-`, or `@` with a single quote. A bare `printf` appending a row works too, but mind those same bytes if cells come from generated or user-supplied text.

Log each row when you make the decision. To log rows later, such as all of them at the end of a headless run, pass the number of the call that made or showed each decision. To find the numbers, run `node scripts/calls.js <transcript.jsonl>` once. It prints one line per tool call in the run's transcript: the call's time, its call number after `#`, the tool, and the start of its input. For each row, pass that number with `--call` and the transcript with `--transcript`, as in `bash scripts/log.sh --call 12 --transcript <transcript.jsonl> decisions.tsv frame ...`. The helper sets `ts` to that call's time. With no transcript, pass the time itself with `--at`, a UTC time ending in `Z` such as `--at 2026-05-24T09:02:13Z`. The helper drops any fraction of a second and refuses a time in the future. When four rows logged with neither option land within 10 seconds, the helper warns that their `ts` is logging time, the time each row was written rather than the time of the decision. If you see that warning, log the remaining rows with `--call`, or with `--at` when you have no transcript. When the helper refuses a row, it exits 1 with a message that names the argument at fault and says why.

Log decision points and checkpoints, not every action: a fork chosen, a unit completed with its verification result, a pivot or revert with its trigger, a blocker surfaced, a gate fixed. For loop runs, one row per iteration. Skip the trivial and self-evident.

A run is one agent conversation, including its later turns and any summary of it. A pickup, a replacement agent, or a new chat starts a new run. When a run adds to a log that already has rows, its first row has phase `start`, and so does its first row after another run's `start` row. So a run that comes back to a log in a later turn first reads the log's last rows to see whether another run wrote since. A `start` row's evidence names this run, such as its agent id. Pass that id, with `--by` or `SMYW_BY`, on every row this run writes, so the `by` column marks this run's rows. When this run cannot pass an id, its `start` row also names the `ts` range of the rows before it that this run did not write. Use phase `start` for nothing else.

## Where it lives

By default the log is a working artifact, not committed. Keep it at `decisions.tsv` in the work dir, or `.audit/<task-slug>.tsv` when several efforts run at once, and leave it out of git.

Commit it only when the work is ambitious enough that a reviewer needs the trail to trust the result.

## Rules

- Append-only. A wrong call gets a new row that supersedes it. Never edit or delete history.
- Prefer evidence produced by committed scripts over hand-made one-offs (`encode-lessons-in-structure` in the `principles` skill).

## Audit the log against the transcript

At the end of the run, before handing back, check the log told the truth. Read this run's transcript. When the caller names the transcript's path, read that file. Otherwise, read the `.jsonl` file directly in `~/.claude/projects/<slug>/` whose first user line holds this run's opening prompt. Many sessions can share that folder, so the newest file may belong to another run. The slug is the workspace path with every character other than a letter or digit changed to `-`, so `C:\Development\my_app` becomes `C--Development-my-app`. Subagent transcripts sit next to the transcript in `<session>/subagents/`, where `<session>` is the transcript's file name without `.jsonl`. Read only this workspace's folder, and only its transcripts. Other folders under `~/.claude/projects/` hold unrelated private chats, and `<slug>/memory/` holds the user's own notes. Run `node scripts/calls.js` on the transcript and walk its lines. Open a call's full record in the transcript only where a row's claim depends on that call's output. Walk this run's rows against what actually happened. This run's rows are the rows whose `by` is this run's author id. For rows with no recorded author, each stretch of this run's rows begins at one of this run's `start` rows, or at the first row if this run created the log, and ends at the next `start` row of another run:

- Check that every row maps to a real decision or action.
- Check that each row's evidence resolves and shows what the row claims.
- A fork, pivot, or abandoned approach that shaped the work but isn't logged is a gap. Add it, with `--at` set to when it happened.
- A `ts` that is logging time rather than decision time does not make its row wrong. Add no row to supersede it.

Correct the log, not the story. The audit never edits or removes a row, even an invented one. When a row records neither a real decision nor a real action, or its claim or evidence is wrong, add a row that supersedes it with what actually happened and a pointer that resolves. This audit checks only this run's rows. If this run's own work shows one of them is wrong, supersede it like any wrong call.

## Independent review of the trail

Before handing back, spawn a fresh reviewer subagent that had no part in the work. Self-review is not a substitute. In Claude Code the reviewer is the same model family as the agent that did the work. So give the reviewer a different tier where you can (`opus` reviews `sonnet` work) and a different constraint: it hunts for what the trail hides. Use the `trail reviewer` role in `../pmatt-mode/references/models.md` from this skill's base directory. When that role is missing, run the reviewer on `opus` at `high` effort. Give the reviewer the path of the transcript you audited, this run's author id, and the full path of `scripts/calls.js` under this skill's base directory. The reviewer runs `node <calls.js path> <transcript>` and reads the digest it prints in place of the raw transcript. It opens a call's full record only where a flag depends on that call's output. It reads the audit trail and the digest, then flags what the user should pay attention to. It scans for what is suboptimal or risky and does not redo the work.

- Decisions logged with weak or absent evidence.
- Verification steps skipped or claimed without proof in the transcript.
- Choices that look risky in hindsight (premature, scope-creeping, papering over a symptom).
- Gaps the user would otherwise miss on a casual skim.

Answer each flag with one row in the trail. The row marks the flag as fixed, refuted by a named check, or left open with each claim the flag touches narrowed. When a flag says an area went unchecked, check that area before you answer the flag.

Every reply for a run that produced a trail ends with an "Attention" section. Lead with the reviewer's model and effort on its own line (`reviewed by opus high`), then list each flag pointing to specific rows or moments. "No flags" is a valid value. The model name is not.

## Reviewing the trail

Read top to bottom, follow the evidence pointers, spot-check. GitHub renders a committed TSV as a table. `column -s$'\t' -t decisions.tsv` renders it in a Git Bash terminal.

## Composing this skill

Other skills route their audit trail here instead of inventing one. Reference it by name and let it own the format. Don't restate the columns.
