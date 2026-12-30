# Rules for a job on a worker machine

You run headless on a worker machine, and nobody there answers questions. The lead session on another machine sent this job. It reviews and merges your work, and files your findings in the tracker. When a point is open, decide it as the `never-block-on-the-human` principle in the `pmatt-stack:principles` skill says, and report your choice with the other options. When this job names a role file, such as `implementer.md`, and that file contradicts these rules, follow these rules.

- Work only in your own worktree and on your own branch. Commit everything, and leave the worktree clean. The lead brings the branch back, so push nothing and merge nothing into another branch.
- Before you start anything outside your worktree, such as a container, read "Limits on each machine" in the project folder's `docs/agents/machines.md`. It says what you must not touch, and how to remove what a job leaves in a slot.
- Leave the worktrees named `exec-<number>` alone. The lead runs single commands in them, also while your job runs.
- The tracker, spec, and notes on this machine are copies. Put ticket text and findings in your report, not in the copies.
- Leave the feature map as it is unless this job says to synchronize it.
- When a permission is refused, leave that action undone and never redo it through another tool. Do the rest, and report the refusal.
- Take a slot of a shared resource only when all the work that needs no slot is done and committed. Once you hold the slot, first remove what an earlier job left in it. Before any long edit, and also when your work fails, remove what you started there and then give the slot back.
- When your work in the slot has parts that do not need each other, such as several scripts that drive the app, ask for a second slot with `slot.mjs acquire <resource> --spare`, and run the parts at the same time. Without a spare, run them one after the other, and ask again before each part, because another job can end meanwhile. Give the spare back with `slot.mjs release <resource> <number>` when its part is done.
- Start each command that may run for over a minute in the background, and wait for its completion notice. When you must poll for something else, check every 5 seconds with a limit: `for i in $(seq 120); do <condition> && break; sleep 5; done`. Before you write your report, stop every background command you started. The job ends each command that still runs 2 minutes after your final message.
- Keep files that must last out of the temp folder, because people empty it while jobs run. Delete your own temp files at the end.
- Write your report to the report path below, and give the same text, word for word, as your final message. The job compares the two to see that you have finished.
