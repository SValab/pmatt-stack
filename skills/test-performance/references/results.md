# Measured results

Times are wall times. "Runs" is how many runs stand behind the "after" number. A row with one run is a hint, not proof. Machine for suite A: Windows 11, 16 threads, 31 GB of memory, Docker Desktop.

## Suite A, December 2026

TypeScript, Vitest, 144 test files, 1,511 tests, Postgres in Docker, sign-in and job-queue tests.

| Suite | Before | After | Runs |
|---|---|---|---|
| Check command | 384 s | 193 s, 198 s | 2 |
| Main tests alone | 285 s at 4 workers, with failures at 6 | 129 s, 135 s at 6 workers | 2 |
| Generator tests | 714 s | 270 s | 1 |
| Data import tests against SQL Server | 454 s, and 244 s on a quieter rerun | 92 s | 1 |

### What worked

| Change | Effect | Runs |
|---|---|---|
| Files share a worker's loaded modules | 285 s to 222 s at 4 workers, 251 s to 190 s at 6 workers with failures in both | 1 each |
| Database in memory, on top of that | 222 s to 167 s at 4 workers | 1 |
| Type-aware ESLint, one process per group of packages in place of 2 workers over the whole repo | peak memory 8.6 GB to 4.9 GB, 159 s and 176 s to 147 s and 163 s | 2 |
| Relay that dials unanswered connections again | 6 workers became usable: 4 to 26 failures in earlier settings became none, at 157 s | 1 |
| Independent check steps side by side | 384 s to about 210 s for the check command | 2 |
| Tests of one import file side by side | 244 s to 103 s, 134 s and 92 s | 3 |
| Each generated-code check run once | 714 s to 270 s | 1 |
| Real pause in the pretend-clock loop, 25 ms to 1 ms | 123 s to 97 s for three files | 1 |
| Module tests that mostly wait, side by side, with shorter waits | 94 s and 88 s to 46 s and 46 s | 2 |
| Every static check command side by side, as many as free memory and half the threads allow, with the type-aware lint rules on the native TypeScript compiler | 244 s and 215 s to 67 s and 69 s on 24 threads | 2 |
| Memory limit of a type checker written in Go, 2 GB to 4 GB. Near its live memory, it spent most of its CPU on garbage collection | 30 s and 28 s to 18 s and 17 s, and about 318 s of CPU to 77 s | 2 |
| Pruning and shorter waits together, 36 tests fewer | 157 s to 129 s and 135 s for the main tests | 2 |

The largest measured gains came from shared setup, shorter waits, and running work side by side. Pruning was never timed on its own.

### Slow check, on 24 threads and 64 GB

| Change | Effect | Runs |
|---|---|---|
| Four independent slow parts at once: generated code, imports, release images, browser tests | 29.7 min to 14.2 min, but one import test went from 48 s to over its 120 s limit | 1 |
| The same, with the imports after the part that uses every core, and the browser tests after the release images, because both sent email to one supplier | 14.3 to 14.9 min, all pass | 3 |
| Side by side only with 24 GB free | One run right after another took 27.9 min, in turn. It now waits up to 3 minutes, because Docker gave memory back about 90 s after a run | 1 |

### What was taken back

| Idea | Result |
|---|---|
| 8 workers in place of 6 | 151 s and 165 s against 153 s to 157 s: no steady gain |
| Pretend clock in steps of 1 s | 109 s against 97 s for the shorter pause, and it broke a test |
| Postgres with housekeeping off and minimal logging, already in memory | 116 s against 108 s for 122 of the files, one run each: no gain |
| Prettier with `--cache --cache-strategy content` | saved about 3 s of 43 s, and from the second run on it passed a file with a syntax error (Prettier 3.10.3) |
| ESLint with `--concurrency=4` | 56 s and 62 s against 64 s and 65 s: too little for the memory |
| Tests at a lower process priority, so that lint ends sooner | 188 s and 196 s against 193 s to 213 s, and a race showed up |

### Wrong turns

- Timeouts at 6 workers were blamed on load at first. They were unanswered connections.
- The first relay used up the Windows ports, and the second dialled cancel requests again for ever.
- Two tests passed in their own worktrees and failed in the merged full run. Both were races against a pretend clock. Helpers' green runs do not stand in for the merged run.
- A letter test held a fixed date and would have failed from the next day. It was found only because the work ran past midnight.

## Suite B, December 2026 and January 2027

TypeScript, Vitest, 832 test files, 10,663 tests, Postgres in Docker. Machine: Windows 11, 24 threads, 64 GB of memory. Each row compares the same 112 API test files, with both versions running side by side.

| Change | Test time before | Test time after | Runs |
|---|---|---|---|
| Build a shared starting state once per worker, and copy it per test | 1,639 s | 1,381 s | 1 |
| Run the tests in a Linux container on the database's network | 1,184 s | 808 s | 1 |
