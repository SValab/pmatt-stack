# The run log

The run log lives at `.scratch/<spec-slug>/run-log.md` in the main checkout. Start it from this layout:

```
# Run log: <spec-slug>

## Facts

- Remote: <remote name, or none>
- Integration branch: <branch>, cut from <base> at <sha>
- Static command: `<the test plan's Static run: the checks with no tests>`
- Near command: `<the test plan's Near run: only the tests beside a change>`
- Affected command: `<the test plan's Affected run: every test a change reaches. It runs once for each ticket, on its last commit before the merge>`
- Suite command: `<the test plan's Full run, after the lockfile's dependency install, such as npm ci, so a merge that adds a dependency installs it>`
- Suite minutes: <minutes of one full run on the base>
- Suite cores: <the suite's worker count, or exclusive when the run holds fixed names or ports; finish passes it to the gate. 0 when the suite command takes its cores itself>
- Suite timeout: <minutes after which the gate kills a hung suite, about three times Suite minutes. finish leaves it out when Suite cores is 0>
- Slow command: `<the test plan's Slow run, or none>`
- Slow cores: <the Slow run's worker count, or exclusive>, for its gate command
- Browser command: `<the command that runs only the browser tests, behind the gate or, with worker machines, on one of them through machine.mjs exec with --needs for the slot of the app, or none>`
- Confirm command: `<the command that runs every formal skill's merge tier and moves its sync commit, such as its check command with --confirm, or none>`
- Deep formal command: `<the command that runs every formal skill's deep tier, such as its check command with --deep, or none>`
- <each other fact that overrides a default of the skill, such as ports already taken>

## Uncovered patterns

## Shared pieces

## Duplicate shapes

## Live systems touched

## Agents

| Seq | Agent id | Role | Ticket | Branch | Worktree | State | Started | Stuck after | Plugin |
|---|---|---|---|---|---|---|---|---|---|

## Merges

| Ticket | Branch | Kind | Sha | Suite | Minutes |
|---|---|---|---|---|---|

## Rules cited

| Rule | Tickets |
|---|---|
```

`merge-ticket.mjs finish` reads `Remote:` and `Suite command:` from the Facts block, and refuses to run without them. It reads `Suite cores:`, `Suite timeout:`, and `Confirm command:` when present. In a hub, write one of each per code repo, as `- Remote (<repo folder>): ...`. A scoped line wins over the plain one.

In `lead.mjs take`, a `Plugin:` line gives the commit that the job's session loaded on its own machine.

With worker machines, let the suite run on one of them, through the `exec` command of the `multi-machine` skill, and set `Suite cores: 0`. The command then takes its cores from the gate of the machine that runs it, and its timeout is that gate's `--timeout`:

```
- Suite command: `node <multi-machine>/scripts/machine.mjs exec any -- "node <dir>/scripts/heavy-gate.mjs --cores <workers> --timeout <minutes> -- '<the Full run>'"`
```

The single quotes keep all of a Full run such as `npm run lint && npm test` in the gate: without them, Bash ends the gate's command at `&&`. The gate runs that line with the machine's default shell, which is `cmd` on Windows. When the Full run itself holds a quote, put it in a script.

When one Full run takes more than about 5 minutes and two or more machines have room, split it into parts that run at the same time. Put the Static run, which is the checks without tests, in one part, and one shard of the tests in each of the other parts. Give each part its own gate:

```
- Suite command: `node <multi-machine>/scripts/machine.mjs exec any --part "static=node <dir>/scripts/heavy-gate.mjs --cores <workers> --timeout <minutes> -- '<the Static run>'" --part "tests-1=node <dir>/scripts/heavy-gate.mjs --cores <workers> --timeout <minutes> -- '<the tests, shard 1 of 2>'" --part "tests-2=node <dir>/scripts/heavy-gate.mjs --cores <workers> --timeout <minutes> -- '<the tests, shard 2 of 2>'"`
```

Together, the parts must run everything that the Full run runs. Before the first merge, add up the tests that the shards run, and compare the total with the number of tests in one Full run. Time the split command and the unsplit command once each, and keep the faster one. In one project, a Full run of 11,273 tests took 9.9 minutes whole on one worker and 5.2 minutes in three parts on two workers. With one part on the lead's slower machine it took 7.7 minutes.

`any` can fall back to the lead's own machine, so use it only when the gate script has the same path on every machine. Leave the dependency install out of the command, because the `prepare` command in the facts file of the machines runs it.

Change the three tables only with `node <dir>/scripts/run-log.mjs <run-log.md> <command> <args>`. Run it with no arguments to print each command's arguments. `lead.mjs` writes this plugin's commit in the `Plugin` column, so that a later comparison knows which version built a ticket. In a log without that column, the script leaves the commit out. `merge-ticket.mjs finish` runs `add-merge` for you. `cite <rule> <ticket>` records that a blocking finding on that ticket cited that written rule, and prints how many tickets have cited it. `rules` prints the cited rules with their tickets, or `none`. `agent <agent-id or job>` prints one agent's row as JSON.

The script exits non-zero and leaves the file as it was when the file, a table, or a column the command looks up is missing, when `set-state` names an agent id the table lacks, or when `add-agent` names one it already holds.
