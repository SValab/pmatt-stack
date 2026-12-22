# Processes and temp files

A test that starts git, node, a shell, or any other program pays for each start. On Windows one start costs 100 to 250 ms, and more when the machine is busy or antivirus scans the files.

## Count them first

Trace the processes one slow test starts with [spawn-trace.mjs](../scripts/spawn-trace.mjs), then sum the log by program and subcommand. "Trace the processes one test starts" in [node-test-examples.md](node-test-examples.md) has the commands. Other runtimes have their own process-trace tools.

## Start fewer

- **Build a fixture once per test process, then copy it for each test.** `node --test` gives each file its own process, so when files hold one or two tests each, build the fixture once per run in the launcher and pass its path in an environment variable. Git repos copy correctly, except that a clone's `.git/config` holds the absolute path of its remote. Rewrite that path in each copy. On Windows git writes it with doubled backslashes.
- **Fake the programs** a test does not need to run for real.
- **Call code in-process** when a test only needs its result. When it needs one function's result, export that function and test it directly.
- **Share one build between read-only checks**: make them subtests of one test, or one test with one comparison.
- **Copy the workspace once per file**, link its installed packages, and restore only the files a test touched.

## Split and order

Split a file whose time is far above the summed file time divided by the files that run at once, then start the slowest first. `node --test` sorts files by name whatever order you pass, so it needs a launcher that calls `run()`. "Start the slowest files first" in [node-test-examples.md](node-test-examples.md) has one.

## Temp files

Give each test process its own temp root: set `TEMP`, `TMP`, and `TMPDIR` in a preload, so that the programs the tests start use it too. On Windows a process cannot delete its own root as it exits, because it still holds files open there. Have each run delete the roots of processes that have ended, one entry at a time, because one locked file stops a recursive delete.

## Gotchas

- A temp root's name can match a filter in a test. One suite kept only folders whose path contained `run-`, and a root named `run-XXXX` matched them all.
- In `node --test`, top-level tests of a file run in turn. They run together only inside `describe(name, { concurrency: n }, ...)`.
- A preload in `NODE_OPTIONS` with a relative path breaks every node process that a test starts in another folder. One such run hung for 54 minutes. Pass an absolute `file:///` URL.
- The `timeout` option of `run()` applies to a whole file, not to each test.
- `run()` adds its `execArgv` after the parent's own. When the launcher also loads the temp-root preload, each child nests its root inside the parent's, and git fails with "Filename too long". Keep the parent folder in an environment variable, so each child uses the same one.
- The `test:pass` and `test:fail` events at nesting 0 each carry one top-level test, not a whole file. Sum them per file.
- Antivirus and PC-cleaning tools slow every process start. Name the one you saw, and leave its settings to the user.
