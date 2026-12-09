# Check from a repeated breach

Two tickets' reviews cited the same written rule in a blocking finding. You turn that rule into a check (the `encode-lessons-in-structure` principle). Your brief names the rule and your branch, `<integration>-check-<slug>`, whose prefix is the integration branch.

1. Check out your branch from the integration branch tip.
2. Add a check that decides the rule. Prefer a rule in a linter the repo already runs, then a test, then a script. Add the check to the repo's check command, and create that command if the repo has none. When no check can decide the rule without judgment, report that and commit nothing.
3. In the same commit, fix every place in the repo that already breaks the rule. A check that lands red fails every later implementer's suite on code that implementer did not write.
4. Run the full suite once, through the gate command your brief names, in the background, and wait for its completion notice.
5. Report your branch, your worktree's absolute path, the check you added, and the commit the suite passed at.
