# Runner and check command

## Workers

- A run takes at least as long as its slowest file, and at least the summed file time divided by the workers. When the run is near that floor, only less work helps.
- More workers make each test slower. In one suite, 8 workers raised the summed file time from 748 s to 970 s and saved nothing.
- Containers use cores that the runner does not count. Watch the Docker machine's CPU as well.
- Failures that appear with more workers are findings. Explain them before you settle for fewer workers.

## Module loading

In Vitest, `isolate: false` lets the files of one worker share loaded modules. In one suite of 144 files it cut 251 s to 190 s at 6 workers, in runs that still had connection failures. Files that replace modules, or read configuration once per process, still need their own process: put them in a project that keeps isolation.

## Order

- Start the slowest files first. A slow file that starts last ends the run alone while the other workers sit idle.
- Vitest uses its cached results to run the longest files first, but only within its project order. Projects start in order of their names, and isolated files go first. Checked on Vitest 5.1.2. Projects with the same `sequence.groupOrder` run together and must share one `maxWorkers`. So a project's name can decide which files run last.
- `node --test` sorts files by name. See the launcher in [processes.md](processes.md).

## Side by side inside a file

Tests in one file run in turn by default. Run them side by side when each has its own data and mostly waits.

- In Vitest, set `sequence.concurrent: true` on a project for whole files, or use `describe.concurrent`. Setting it with `vi.setConfig` inside a file has no typed option.
- Check first for shared state: environment variables, the working directory, module variables, spies, a fixed port, captured console output.
- Keep files in turn when their tests move a pretend clock against real work, or are bound by CPU. On one saturated machine, running the tests inside a file side by side made the suite slower.
- Each test's own time goes up, because it counts the shared wait. Compare the file's time or the run's.

## Check commands

A check command that runs type check, lint, format, build, and tests in turn wastes most of the machine.

- Run the independent steps a few at a time, and the tests last with live output. Print each other step's output when it ends, so the lines do not mix.
- After a failure, start nothing new, let running steps end, and exit with a failure that names the step.
- Look for one slow single-threaded step, often type-aware lint. Start it first, beside everything else. It slows down beside the tests (65 s alone, 195 s beside them in one suite), and may then end last. Running it beside the tests is still faster than running it in turn.
- A step that writes a file another step reads cannot run beside it.
- Two parts that write to one database, or send email to one address, are not independent. Search both for the ids they share before you run them side by side.
- When side-by-side parts overload the machine, move the part with the tightest time limits behind the part that uses every core, before you raise a limit.
- In Vitest 5.1.2, `--exclude` on the command line had no effect on files that a project includes. Give the files a project of their own, and check with `vitest list --filesOnly` that each file runs once.
- Type-aware lint keeps the types of every package it has met until its process ends, and each `--concurrency` worker keeps its own copy. When it runs a machine out of memory, give each group of packages its own process, and let the last group be everything the others leave out. Compare the findings of both ways on faults planted in each group.

## Slow suites that repeat themselves

Read what each slow test runs. One generator suite ran the full check several times on the same generated code, once per question. Running each check once and asking every question of that one result took it from 714 s to 270 s. A test that checks whether a rule rejects bad code can lint the one bad file, not the whole workspace: 63 s became 6 s.
