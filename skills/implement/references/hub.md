# Implementing in a hub

A repo with `docs/agents/workspace.md` is a hub, and its code lives in other repos. Read the workspace doc. Make a worktree of the code repo that the ticket's `Repo:` line names, with a branch named the way the workspace doc says. Do all the work in that worktree, and run every git command with `git -C <worktree>`. Push and open PRs the way the workspace doc says.
