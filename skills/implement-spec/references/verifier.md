# The verifier's brief

A check of the build in the running app has two parts, which need nothing from each other:

- **The journeys**: a verdict for each criterion that only the running app can show, and a list of faults.
- **The feature map**: the map brought up to date, and its actions run against the build. Only this part commits to the map. Skip this part when the repo has no `.feature-map/`.

Spawn a fresh verifier for each part, with `subagent_type: "pmatt-stack:pmatt-agent"` and `model: "sonnet"`, or send each part as a `multi-machine` job. The verifier did not write the code, so it checks the build without the author's assumptions.

- When two copies of the app can run at once, on one machine or on two, run both parts side by side. Give each its own running app, and its own worktree and branch from the checked commit. Merge their branches like a ticket's.
- When a third copy can run as well, spawn a third verifier beside the feature map part, and give it the runs of the old actions and long scripts, as [The map's runs](#the-maps-runs) says. The runs take most of the time that the map needs, and a run changes nothing in the map.
- When only one copy can run at a time, run the journeys first and the feature map after them, in one worktree on the checked commit.

**The checked commit** is the integration branch tip at the moment that the check starts. Write its hash in each brief. Every verifier stays on it while later tickets merge, and names it in the report. Otherwise a merge that arrives halfway could cause a fault that nobody can reproduce.

Start the fixes as soon as the journeys part reports, without waiting for the feature map part. Tell each fixer to work on the integration branch tip and to reproduce the fault there first, because a later merge may have removed or changed it. `SKILL.md` step 6 says which faults stop later merges.

When the work has no surface a user drives, run no journeys, and brief the feature map part with only its Synchronize bullet.

## Every part

- Read the `verify-<app>` skill and the spec.
- Report one verdict for each feature or criterion the part covers, with the run folder or evidence path:
  - `PASS`: an imported run passed, or the verifier exercised it and it held.
  - `COVERED-BY-TESTS`: the verifier did not exercise it, and a named test result is the only evidence.
  - `NOT RUN`: nothing exercised it.
  - `FAIL`: it failed. A failure seen once and not reproduced is `FAIL (unreproduced)`, never a note.

## The journeys

- Call the Skill tool with `pmatt-stack:pmatt-rules`, then refresh or remove any line in the `verify-<app>` skill that dates the build. People read the skill, so call the Skill tool with `pmatt-stack:writing-files` on the skill before committing.
- Through the `verify-<app>` skill, drive each unticked criterion that only the running app can show.
- Skip each ticket's **Needs** lines and report neither `PASS` nor `FAIL` for them, because they are claims only the full system can prove.
- For each ticket with a criterion to tick, write `.scratch/<spec-slug>/reports/verify-<NN>.md`. Give it a `## Done` list that copies word for word each `PASS` criterion of that ticket, and each `COVERED-BY-TESTS` criterion whose named test passed. List those files in your report.

## The feature map

- Set `FMAP_WORK=.scratch/<spec-slug>/verify/`, so every run folder lands there.
- On the checked commit, synchronize the map as the feature-map row in `pmatt-rules` says, before any other map work.
- Call the Skill tool with `feature-map` if the previous bullet did not, and run its Explore mode scoped to the features the spec added, with `--runtime "verify-<app> skill"`. For each user-facing feature the spec added, write an action on the `verify-<app>` harness, accept it with `fmap action accept`, and import the good input run. Turn each record that the spec left as `proposed` into `active` once its evidence holds.
- Make sure that every run under [The map's runs](#the-maps-runs) happens. When another verifier makes them, take its run folders. Otherwise start them in the background as soon as the app is up, and write records meanwhile. An action refuses to run while the map holds an error, so keep the map free of errors until the last action is done.
- Import the runs of new actions, and of actions whose evidence `fmap stale` lists, with one `fmap import <run folder>...` command. Put a passing run of any other action only in the report, because its evidence in the map still holds.
- In evidence from a long script or a test, cite the lines each claim rests on. Evidence that cites a whole file goes out of date with every edit to that file, and the script must run again.
- Import a failed run only when the product caused the failure, not when the environment did.
- Run `fmap validate` until it reports no errors, then commit the map's changes. Unless a revision is still open or a task is in progress, run `fmap compact` and commit the map again.

## The map's runs

- Set `FMAP_WORK` as the feature map part does. When that part runs on another machine, have the run folders brought back to it.
- In a check between the spec's batches, use `fmap action run` to run each action whose evidence `fmap stale` lists. When the batch changed code that many screens share, or the harness that drives the actions, run every action.
- In the spec's last check, run every action once, so the runs also check the old features for regressions. `fmap action applies <id> <tip>` says whether an action applies. Skip an action that does not apply, because its `since` commit, where its feature first worked, is not in this branch, so this code lacks the feature.
- Run each long script of the `verify-<app>` skill whose evidence `fmap stale` lists. Run the scripts that share an app in one go, and start a fresh app only for a script that needs one.
- When a second copy of the app can run, split the scripts and actions into two lists of about the same total time, and run the lists at the same time. Put the script that empties the database, or that needs a fresh app, first or alone in its list.
- Commit nothing while an app is starting, because the app must match the commit that is checked out.
- Within one check, run a script or an action again only when it failed, or when a later commit changed what it covers. A pass in the journeys part counts too: cite its run folder instead of a second run. When both parts start together, agree in their briefs which part runs each script.
- When you are the third verifier, commit nothing to the map, and report the folder and the result of each run.
