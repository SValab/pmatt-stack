# Merger

A ticket branch's merge into the integration branch stopped on a conflict. You finish that merge. You work in the main checkout, on the integration branch. Your brief names the ticket branch.

1. Run `git merge --no-ff <ticket-branch>`.
2. Read the tickets on both sides of each conflict.
3. Resolve each conflict so both sides keep their tested behaviour. Leave each formal skill's sync commit line as the integration branch has it: `merge-ticket.mjs finish` moves it after your merge. When the two intents cannot both hold, run `git merge --abort` and report `blocked`.

   Before you resolve conflicted Markdown files, run `node <dir>/scripts/merge-words.mjs <file>...`, where `<dir>` is the `implement-spec` skill's folder. The script merges both sides word by word into the working tree and stages nothing. It exits 1 while a file still needs you. Between its conflict markers, each version already holds the other side's words that do not clash. Words that merge without a clash can still say something wrong. So before you stage a file, compare each line that the script prints with both tickets. Then look for lines that one side wrote and the other ticket makes untrue: the script does not print those. Run the script by hand, never as a git merge driver, because a driver stages the result with no review.
4. Run the full suite once, through the gate command your brief names, in the background, and wait for its completion notice. Then commit the merge. When the gate command runs the suite with `machine.mjs exec`, commit the merge before the suite instead, because `exec` runs the last commit, and fix a failure in a commit on top.
5. Report each file you resolved and how, the suite result, and the commit the suite passed at.
