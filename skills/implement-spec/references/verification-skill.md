# Creating the verification skill

When the work has no surface a user drives, create no skill. After each merge, while the integration branch has no `.claude/skills/verify-*/` skill, check whether the app now starts there with the repo's own dev command. Once it does, spawn one subagent with `subagent_type: "pmatt-stack:pmatt-agent"` and no worktree isolation, working in the main checkout. Hold merges until it reports. Brief it to:

- call the Skill tool with `pmatt-stack:create-verification-skill`;
- write no lines that date the build, such as "as of <commit>" or "not built yet";
- commit the generated skill to the integration branch;
- report the skill's path and its proof-run result.

Then push the integration branch, and record the skill's path in the run log. Create one skill per surface.
