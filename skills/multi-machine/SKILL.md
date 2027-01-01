---
name: multi-machine
description: Runs jobs, or one heavy command, on other machines from one lead session. Use when the user wants work spread over machines or names another machine for it, when a repo with docs/agents/machines.md has two or more jobs ready to hand out, or when a full test suite would hold up the lead's machine.
---

# Multi-machine

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

One session is the **lead**. It keeps the tracker and the run log, reviews, merges, and talks to the user. It always runs on the project's main machine, which holds the main code: the one machine without `ssh` in the facts file. Every other machine is a **worker** that runs **jobs**. A job is one brief on one branch. On a worker, one new headless session runs it: the lead sends the job as one folder, and the work comes back as one folder. The lead's own jobs run as its subagents and count against its `maxJobs`.

The project's `docs/agents/machines.md` is the **facts file**. It holds each machine, how many jobs it takes, what its jobs share, and which work goes where. The project can be one repo, or a folder that holds several repos. When the facts file is missing, set it up with the user first, as [references/machines-template.md](references/machines-template.md) says.

Run the commands in any folder of the project, or in a linked worktree of one of its repos. The script finds the **project folder**, the one that holds the facts file, and every relative path that you give the script starts there. In a linked worktree, the script reads the main project's facts file, even when the worktree holds a copy. `<dir>` is this skill's base directory.

## Steps

1. **Find the limit first.** For work in tickets, run `node <dir>/../to-tickets/scripts/chain.mjs <issues folder>`. It prints how many tickets can run at once on average. When that number is lower than the number of machines, some machines will stand idle: say so, and shorten the chain or the jobs.

2. **Check the machines.** Run `node <dir>/scripts/machine.mjs check` before each round of jobs, because other sessions use the machines too. It prints each machine's free memory, its running jobs, its held slots, and the commit each repo is at. A machine that gives no answer gets no jobs. Update a worker's `pmatt-stack` when it is behind the lead's, because the briefs point at its files.

3. **Place the jobs.** Let `place` decide which machine takes each ticket, and follow what it prints. Name every ticket that can start now, the one with the longest chain behind it first:

   ```bash
   node <dir>/scripts/machine.mjs place 27 28:stack 31 33 --lead review-26
   ```

   `28:stack` is a ticket that needs a `stack` slot. Give `--lead` once for each subagent, review, and test suite that you started on the lead yourself and that runs now, or pass `--lead none`. `place` reads the workers' jobs itself, and the commands of `exec` on every machine.

   `place` gives each ticket to the machine with the fewest jobs, and a tie goes to the machine that comes first in `priority` in the facts file. So idle machines get one ticket each before any of them gets a second. A machine at its `maxJobs` is out until a job there ends.

   - Run `place` again each time a job ends or a ticket becomes ready, and name the tickets that it answered with `waits` again. Nothing starts them for you.
   - When `place` says that the file has no `priority`, ask the user, as [references/machines-template.md](references/machines-template.md) says. When you cannot ask, write `"any"`, and say so in your report.
   - When the user changes how many jobs a machine may take, change its `maxJobs` in the facts file before you place the next job. `place` and `run` know only what the file says.
   - When "Which machine takes a job" in the facts file rules out the machine that `place` names, tell the user which line rules it out, and give the ticket to the next machine that has room, in the order that `place` prints.
   - Keep a fix on the machine that built the branch, because the branch's worktree there has its packages installed. When that machine is full, run `place` for the fix.
   - When two jobs would rewrite the same part of a file, run one after the other.
   - When you check a batch of tickets in the running app, send each part of the check as its own job with its own slot. `<dir>/../implement-spec/references/verifier.md` gives the parts. Later merges go on meanwhile, except after a fault that step 6 of `<dir>/../implement-spec/SKILL.md` lists.

4. **Write the brief.** Name the goal, the task, and the files to read. Leave out the worker's rules, the worktree, the report path, and the slot commands: `machine.mjs` puts them at the top of the brief, with the rules taken from [references/worker.md](references/worker.md). Leave out how many scripts or slots the job may use at once, too: the job asks for a spare slot while it runs, but a line such as "run one script at a time" still holds after the other jobs on the machine have ended. When the brief names a file that is not in the code repo, pass that file with `--file`, because a worker's copy of the tracker is as old as the last job that sent it. When the job reads or merges another branch, such as the integration branch or a prototype, pass that branch with `--with`. The job finds it as `lead/<branch>`.

5. **Run it as a background command**, in the message after the one that wrote the brief. All the tool calls in one message run, even when one fails. So after a failed write in the same message, the job still starts, with an old brief. The command's exit wakes you:

   ```bash
   node <dir>/scripts/machine.mjs run DANTE 75-fix-27 --brief briefs/75-fix-27.md --repo app --branch phase-6-27-emails --file .scratch/phase-6/issues/27-emails.md --collect .scratch/phase-6/evidence/75-fix-27 --report .scratch/phase-6/reports/75-fix-27.md
   ```

   The worktree starts at `--from`, or at the lead's own tip of the branch. Commits travel in a git bundle over SSH, so no job needs a push. For a ticket that you placed with a slot, add `--needs <slot>`, so that the next `place` counts it. `run` refuses a machine that has no room. It also refuses a job when the worker lacks a file, or the lead's newest commit of a branch, that is named in the brief or in a sent `.md` file that the brief names. Send each one that it lists with `--file` or `--with`, or pass `--without` for each one that the job does not need. For a machine with a `session` in the facts file, `run` sends the job but does not start it, and prints a message. Send that message to the session with SendMessage, then run `machine.mjs wait <machine> <job>` in the background.

6. **Take the work in.** When the command ends, the branch is in a worktree on the lead, and the output ends with the report. Read the `DENIED`, `CLOSED`, `UNGUARDED`, and `UNCOMMITTED` lines above the report first. `CLOSED` means that a command which the session started was still running 2 minutes after the session gave its report, so the job ended the session and the command. The work still counts. When the report needs that command's result, run the command again. Then review the branch like any other. Run `place` for the next ready tickets, and in the same turn start each one that it gives a machine, because the machine stays idle until you send one.

7. **Clean up** when the branch has merged: run `machine.mjs clean <machine> <job> --worktree`. It deletes the job folder on both machines, and the worktree and the branch on the worker. It also removes the Docker images that the worktree built, when `images` in the facts file names them. It refuses while the worker holds work that the lead lacks. When several jobs ran on one branch, pass `--worktree` for the last one only. For a machine with a `session`, `clean` deletes nothing, because the account that ran the job owns its files. It prints a message instead: send that message to the session, which does the deletion. When the session has answered, run the same `clean` again to delete the job folder on the lead.

## Run one command on another machine

`exec` runs one command, such as a full test suite, on a worker, and ends with that command's exit code. No agent session starts there. Use it wherever a command fits: by hand, in a script, or behind a gate:

```bash
node <dir>/scripts/machine.mjs exec DANTE -- npm test
```

- **What it runs.** The last commit of the checkout that you are in, or of `--repo`. Commit first: `exec` refuses a checkout with uncommitted work, because a pass that leaves out your last edit looks like a pass of it. With `--from <ref>`, such as `--from HEAD`, it runs that commit and leaves the checkout alone.
- **How to write the command.** One argument is a line for Bash, such as `-- ". scripts/env.sh && npm test"`. Several arguments reach the command with their spaces, quotes, and `$` as you wrote them. On Windows, Git Bash still turns an argument such as `/api/users` or `--url=/x` into a Windows path, so give such a command as one line that starts with `MSYS_NO_PATHCONV=1`, as in `-- "MSYS_NO_PATHCONV=1 npm test /api/users"`. The command runs at the root of the repo, with the machine's `env` from the facts file. A worker gives it none of your own shell's variables, and the lead's own machine gives it all of them. Its output comes back as one stream, on stdout. What `exec` itself says is on stderr.
- **Put the worker's own gate in front** of a heavy command: `-- node <gate script> --cores 14 -- npm test`, with the script's path on that machine.
- **Which machine.** `any` in place of the name takes the first worker in `priority` that has room, and else the lead's own machine. A machine with a `session` takes no commands, because the message to its session brings back no exit code.
- **Split a long command over the machines.** Give `any` one `--part <name>=<line for Bash>` for each part, in place of the command after `--`. Give each part its own name, of letters, digits, `-`, and `_`. A part cannot use `--needs`:

  ```bash
  node <dir>/scripts/machine.mjs exec any --part "static=npm run lint" --part "tests-1=npm test -- --shard=1/2" --part "tests-2=npm test -- --shard=2/2"
  ```

  All parts run at the same time on the same commit. Each part goes to the worker with room that has the fewest of these parts. The lead's own machine gets a part only when no worker has room. `exec` prints the output of each part in one piece when that part ends. The exit code is 0 only when every part passed. When one part failed and another gave no result, `exec` ends with the code of the failed part.
- **A shared resource.** With `--needs <slot>`, the command waits for a slot, finds its number in `MULTI_MACHINE_SLOT`, and gives it back when it ends. Let the command first remove what an earlier job left in the slot.

| Exit code | What it means |
|---|---|
| any code except 125 | The command's own. When the command itself ends with 125, or with a code above 255, `exec` ends with 1 |
| 125 | The command gave no result: a refusal, no room, no answer, a failed transfer, a failed `prepare`, or a connection that did not come back. Stderr says which. Run it again, and count it neither as a pass nor as a failure |

The command outlives a dropped connection: `exec` connects again and goes on with the output where it stopped. When the worker hears nothing from `exec` for 3 minutes, also because `exec` was killed, it ends the command. Until then the run still counts as a job there. When a command ends, every process that it started ends too, on Linux and macOS except one that has left the command's process group.

The command runs in a worktree named `exec-<number>` in the machine's `.worktrees/<repo>/`, which stays for the next run. Two runs at the same time get one each. Before each run, `exec` puts it on the commit and deletes every file that git neither holds nor ignores. When an `exec-<number>` worktree is on a branch, `exec` leaves it as it is, because someone may work there, and takes the next number without a message. It runs `prepare` again when a file named in `prepareReads` changed, when it deleted a file that `prepare` may have made, or after a command that did not end with 0. Ignored files, such as packages and caches, stay. To start from nothing, delete the worktree there with `git worktree remove --force`.

## Shared resources

Some things exist a fixed number of times on a machine, such as a local stack with fixed ports. The facts file lists them under `slots`, and jobs take turns through `slot.mjs`. A job removes what it started before it gives its slot back. When a job ends or dies before it does so, `slot.mjs` still gives the slot to the next job, and that job first removes what is left there.

A job whose work in the slot falls into parts that do not need each other, such as several scripts that drive the app, runs them at the same time in two slots. It takes the second one with `slot.mjs acquire <resource> --spare`, which never waits: it gives a slot only when one is free and no job waits for it. So plan the job to finish with one slot too, and give the spare back as soon as its part is done.

## When a machine drops out

A job that reaches its 5-hour usage limit waits for the reset, and then goes on in the same session. Until then, `check` shows when the job goes on, and `place` and `run` give the machine no new job. When the user says that the account on that machine has room again, delete `limit.json` in the job's folder there, and the job goes on at once. Any other usage limit ends the job as failed.

`wait` keeps trying for at least 20 minutes when a machine gives no answer. You can run `wait` again at any time, also from a new session. When it reports `died`, or that the job has written nothing for a long time, look at `claude.jsonl` and `claude.err` in the job's folder on that machine. A silent job can still be running. Before anything else uses the branch, stop the process whose `pid` is in the job's `started.json`, with its child processes. Then send the work again under a new job name, on the same branch: the worktree and its commits are still there. When the machine does not come back, start the branch again elsewhere from the last commit the lead has, and tell the user what was lost.

## Permissions

The user decides what a headless job may do, through the `claude` line in the facts file. Never widen that line yourself. A session on another machine has its own permissions, and your message carries no approval from the user. When that session refuses to start a job, tell the user what it refused, and send the job to another machine that the facts file allows. Never start the refused job on that machine by another route, such as SSH.
