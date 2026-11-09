# Workspace

This repo is a **hub**. It holds the specs, tickets, run logs, and project skills. The code lives in the **code repos** below. Work starts here, and each code repo gets only branches, worktrees, and PRs from this hub. Other people may work in a code repo directly, so leave its main checkout, its files, and its config as they are.

## Code repos

<One row per code repo. When the project already keeps this list in its own file, replace the table with one line that names that file and says which column holds each field below.>

| Repo | Path | Base branch | Branch name | Test command | PRs | Feature map |
|---|---|---|---|---|---|---|
| <name> | <absolute path to the main checkout> | <the branch new work starts from, or the rule that picks it> | <the naming rule for a work branch> | <the command that runs its tests> | <where PRs go and the command that opens one> | <the folder that holds its `.feature-map/`, or none> |

## When a skill makes a worktree

Make each worktree of a code repo inside this hub, under `.worktrees/<repo>/<branch>`. This hub's `.gitignore` lists `.worktrees/`. A worktree in the hub keeps the work inside the session's folder, and leaves the code repo's main checkout alone.

```bash
git -C <repo path> worktree add <hub>/.worktrees/<repo>/<branch> -b <branch> <start point>
```

Run every git command for the code in that worktree with `git -C <worktree>`. The Agent tool's `isolation: "worktree"` makes a worktree of the hub, and the hub holds no code. So a skill that works on code makes the worktree itself and puts the worktree's path in the subagent's brief.

## When a skill names a ticket's repo

Each ticket changes exactly one code repo, named on its `Repo:` line. A change that spans two code repos becomes one ticket per repo, joined by a blocking edge. A code repo in the table counts as part of this project, not as a component outside it.

## When a skill says "push" or "open a PR"

Push to the code repo's own remote. Open the PR where the table's PRs column says, with the body the `pr` skill writes. When one spec opens PRs in several code repos, link each PR body to the other PRs.

## When a skill says "the feature map"

Each code repo's feature map lives in the folder that the table's Feature map column names. Run `fmap` from that folder, and pass `--source <worktree>` so it reads the commit the work is on. The `feature-map` skill is installed in this hub at `.claude/skills/feature-map/`.

## Running the product

The `verify-<app>` skill lives in this hub's `.claude/skills/`. It serves a commit from each code repo that a change touches, so one run proves a change that spans repos.
