# Issue tracker: GitLab

Specs and tickets for this repo live as GitLab issues. Use the [`glab`](https://gitlab.com/gitlab-org/cli) CLI for all operations.

## Conventions

- **Bodies and notes**: write each multi-line description or note to a file under `.scratch/` with the Write tool, then pass its contents with `--description "$(cat <file>)"` or `--message "$(cat <file>)"`. Never build a body with a heredoc.
- **Create an issue**: `glab issue create --title "..." --description "$(cat <file>)"`.
- **Read an issue**: `glab issue view <number> --comments`. Use `-F json` for machine-readable output.
- **List issues**: `glab issue list -O json` with appropriate `--label` filters.
- **Comment on an issue**: `glab issue note <number> --message "$(cat <file>)"`. GitLab calls comments "notes".
- **Apply or remove labels**: `glab issue update <number> --label "..."` or `--unlabel "..."`. Separate several labels with commas, or repeat the flag.
- **Tick acceptance criteria**: save the description from `glab issue view <number> -F json` to a file, change `- [ ]` to `- [x]` on each met criterion with the Edit tool, then run `glab issue update <number> --description "$(cat <file>)"`.
- **Close**: `glab issue close <number>`. It takes no closing comment, so post the explanation first with `glab issue note`, then close.
- **Merge requests**: GitLab calls PRs "merge requests". Use `glab mr create`, `glab mr view`, `glab mr note`, and so on: the same shape as `gh pr ...`, with `mr` in place of `pr` and `note`/`--message` in place of `comment`/`--body`.

Infer the repo from `git remote -v`. `glab` does this automatically inside a clone.

## Merge requests as a triage surface

**MRs as a request surface: no.** _(Set to `yes` if this repo treats external merge requests as feature requests; `triage` reads this flag.)_

When set to `yes`, MRs run through the same labels and states as issues, using the `glab mr` equivalents:

- **Read an MR**: `glab mr view <number> --comments`, and `glab mr diff <number>` for the diff.
- **List external MRs for triage**: `glab mr list -O json`, then keep only MRs whose author is not a project member or owner (a contributor's MR, not a maintainer's work in flight).
- **Comment, label, close**: `glab mr note`, `glab mr update --label` or `--unlabel`, `glab mr close`.

GitLab numbers issues and MRs separately, so `#42` is unambiguous once you know which surface the maintainer means.

## When a skill says "publish to the issue tracker"

Create a GitLab issue.

## When a skill says "file on the backlog"

The backlog holds work that belongs to no spec. A backlog issue links to no spec, carries no spec's label, and has the `needs-triage` label. Before you file, search the open issues with `glab issue list --search "<key words>" -O json`. If an open issue already covers the finding, comment on that issue with `glab issue note` and file nothing. In the issue description, name the review and the ticket the finding came from.

## When a skill says "fetch the relevant ticket"

Run `glab issue view <number> --comments`.

## Wayfinding operations

Used by `/pmatt-stack:wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Destination, Notes, Decisions so far, Not yet specified, and Out of scope sections. `glab issue create --label wayfinder:map`. (On GitLab tiers with native epics, an epic may hold the map instead. A labelled issue works everywhere.)
- **Child ticket**: an issue with `Part of #<map>` at the top of its description, linked to the map (`glab issue create --linked-issues <map> --link-type relates_to`), and labelled `wayfinder:<type>` (`research`, `prototype`, `grilling`, or `task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitLab's **native blocking link**, the canonical, UI-visible representation. Add it with the `/blocked_by #<n>` quick action, posted as a note (`glab issue note <child> --message "/blocked_by #<blocker>"`). Native blocking links are a Premium and Ultimate feature. On the free tier, or where unavailable, fall back to a `Blocked by: #<n>, #<n>` line at the top of the description. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's children with `glab api projects/:id/issues/<map>/links`, keeping open issues that carry a `wayfinder:<type>` label. Drop any with an open blocker (a native `blocked_by` link to an open issue, found with `glab api projects/:id/issues/<child-iid>/links`, or an open issue in the `Blocked by` line) or an assignee. The first in map order wins.
- **Claim**: `glab issue update <n> --assignee @me`, the session's first write.
- **Resolve**: `glab issue note <n> --message "$(cat <answer-file>)"`, then `glab issue close <n>`, then append a context pointer (gist and link) to the map's Decisions so far.
