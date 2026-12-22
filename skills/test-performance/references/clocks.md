# Clocks and waits

## Find the real waits

Search tests and test support for `sleep`, `setTimeout`, `delay`, poll intervals, and grace periods. Then look for the waits nobody wrote:

- **Server close.** Closing an HTTP server waits for idle keep-alive connections. A test whose last request was a streamed download ended 3 s late. Let the answer finish first, or close the connections with the server.
- **Library polls.** See "Job queues" in [databases.md](databases.md).
- **Work that blocks on purpose.** A test that holds the process for 3 s to trip a time limit can move the clock that the limit reads, such as `performance.now()`.

Replace a fixed wait with a wait for the event: the row that appears, the job that starts. A test that proves something does *not* happen still needs a short real pause after that event.

## A pretend clock against real work

A pretend clock jumps ahead at once. A database query, a render, or a network call beside it takes real time. That mismatch causes most "only fails on a busy machine" tests:

| What goes wrong | How it looks | Fix |
|---|---|---|
| The clock runs past a time limit while real work is still going | The work "took longer than 5 seconds" in a test that ran for one | Move the clock only while no such work is running. When the product takes a lock for that work, the test takes the same lock before each step |
| The test allows a fixed amount of pretend time, and a retry falls outside it | A hang after the allowance is used up | Wait for the work before the clock moves, then allow only what the rule under test needs |
| Two actions are a pretend second apart, and the test expects their order | The order swaps now and then | A pretend second is a few real milliseconds. Wait for the first action's effect, or compare without order when order is not the point |
| Large steps skip a timer the code sets in between | Wrong outcome at a step size that is "only faster" | Keep the step below the shortest interval in the code. A quarter second worked where one second broke a test |

Speed up a pretend-clock loop by cutting the *real* pause between steps, not by taking larger steps. Cutting that pause also makes every race in the table more likely, so stress those files.

## Dates that expire

When a database or a file system writes real times beside a pretend clock set to a fixed date, the test passes only until the real date moves past that date. Start the clock at the current time, or set every clock in the test. Before you finish, search the tests for fixed dates near today.

## Proving a race

1. Run eight copies of the file at once. A fault that shows once in 40 runs often shows in most of the copies.
2. Record state only at the moment of failure. A debug query inside the loop slows it enough to hide the race: one such fault went from 7 failures in 8 to none.
3. Name the cause from a stored error or a log line, then fix it.
4. Run the eight copies again, twice.
