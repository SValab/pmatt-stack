# The verifier's brief

Spawn the verifier with `subagent_type: "pmatt-stack:pmatt-agent"`, `model: "sonnet"`, and no worktree isolation, working in the main checkout on the integration branch tip. The verifier did not write the code, so it checks the build without the author's assumptions.

When the work has no surface a user drives, brief it with only the Synchronize bullet below, and only when the repo has a `.feature-map/`. Otherwise, brief it:

- Read the `verify-<app>` skill and the spec.
- Call the Skill tool with `pmatt-stack:pmatt-rules`, then refresh or remove any line in the skill that dates the build. People read the skill, so call the Skill tool with `pmatt-stack:writing-files` on the skill before committing.
- Set `FMAP_WORK=.scratch/<spec-slug>/verify/`, so every run folder lands there.
- When the repo has a `.feature-map/`, check out the integration branch tip and synchronize the map as the feature-map row in `pmatt-rules` says, before any other map work.
- Call the Skill tool with `feature-map` if the previous bullet did not, and run its Explore mode scoped to the features the spec added, with `--runtime "verify-<app> skill"`. For each user-facing feature the spec added, write an action on the `verify-<app>` harness, accept it with `fmap action accept`, and import the good input run. Turn each record that the spec left as `proposed` into `active` once its evidence holds.
- Run every action in the map that applies to the integration branch tip with `fmap action run`, and import each run with `fmap import`, so the runs also check the old features for regressions. `fmap action applies <id> <tip>` says whether an action applies. Skip an action that does not apply, because its `since` commit, where its feature first worked, is not in this branch, so this code lacks the feature. Import a failed run only when the product caused the failure, not when the environment did.
- For each unticked criterion that only the running app can show, use the imported run of the action whose `outcome` the criterion names. When no action has that `outcome`, drive the criterion through the `verify-<app>` skill.
- Skip each ticket's **Needs** lines and report neither `PASS` nor `FAIL` for them, because they are claims only the full system can prove.
- Run `fmap validate` until it reports no errors, then commit the map's changes. Unless a revision is still open or a task is in progress, run `fmap compact` and commit the map again.
- Report one verdict for each feature and criterion, with the run folder or evidence path:
  - `PASS`: an imported run passed, or the verifier exercised it and it held.
  - `COVERED-BY-TESTS`: the verifier did not exercise it, and a named test result is the only evidence.
  - `NOT RUN`: nothing exercised it.
  - `FAIL`: it failed. A failure seen once and not reproduced is `FAIL (unreproduced)`, never a note.
- For each ticket with a criterion to tick, write `.scratch/<spec-slug>/reports/verify-<NN>.md`. Give it a `## Done` list that copies word for word each `PASS` criterion of that ticket, and each `COVERED-BY-TESTS` criterion whose named test passed. List those files in your report.
