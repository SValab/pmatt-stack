# The build's draft PR

Open a draft PR when the issue tracker closes work through PRs, or when the user asks for one.

**Opening it.** Open it after the first merge in step 6, because a PR needs at least one commit ahead of main. Mark it as closing the spec and every ticket. Call the Skill tool with `pmatt-stack:pr` for the title and the body. Save the body to a file, and open the PR with `--draft` and `--body-file <file>`. The draft is the exception that `pr` allows for a build skill: step 10 marks it ready once the build passes.

**Finishing it in step 10.** On GitLab, use the `glab mr` commands that match the `gh pr` commands below.

1. Rewrite the body with `pmatt-stack:pr` to describe the merged build, and keep every closing reference. Update it with `gh pr edit <number> --body-file <file>`.
2. Post each ticket's code review report as a PR comment, with `gh pr comment <number> --body-file <report>`.
3. When no merged ticket failed step 9, mark the PR ready with `gh pr ready <number>`. Otherwise, leave the PR a draft.
