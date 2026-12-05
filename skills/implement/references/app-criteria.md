# Criteria only the running app can show

Verify each criterion this way:

1. When the repo has a `verify-<app>` skill in `.claude/skills/`, call the Skill tool with `feature-map`. Run the action whose `outcome` the criterion names with `fmap action run`, and import the run with `fmap import`.
2. When no action covers the criterion, drive it through the `verify-<app>` skill. Then write an action for it on the `verify-<app>` harness and accept the action, as the `feature-map` skill's actions reference says.
3. When the ticket asks for a `verify-<app>` skill, none exists, and the app starts, call the Skill tool with `pmatt-stack:create-verification-skill`, then verify each criterion as above.
4. In every other case, the criterion is unverified, and an unverified criterion is unmet.

Then synchronize the feature map as `pmatt-rules` says for a repo with a `.feature-map/`. In a hub, do the same when the workspace doc names a feature map for the ticket's code repo. When the map is not synchronized, tick no criterion, and report each obstacle as "Map not synchronized: <obstacle>."
