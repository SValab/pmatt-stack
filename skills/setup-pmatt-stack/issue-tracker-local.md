# Issue tracker: Local Markdown

Specs and tickets for this repo live as markdown files in `.scratch/`.

## Conventions

- One feature per folder: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Tickets are one file each at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never one combined tickets file
- Triage state is a `Status:` line near the top of each ticket file, and a triaged ticket also has a `Category:` line (see `triage-labels.md` for the role strings)
- Comments and history append to the bottom of the file under a `## Comments` heading
- Write each file with the Write tool. Never pipe a heredoc into a file.

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/`, creating the folder if needed.

## When a skill says "file on the backlog"

The backlog in `.scratch/backlog/` holds work that belongs to no spec. Each item is one file, `.scratch/backlog/<NN>-<slug>.md`, and `<NN>` counts up across the whole folder.

1. Read the titles of the items in `.scratch/backlog/`.
2. If an item already covers the finding, comment on that item and stop.
3. Otherwise, create the next numbered file. Give it `Status: needs-triage` and a `Source:` line that names the review and the ticket the finding came from.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user normally passes the path or the ticket number.

## When a skill says "tick", "relabel", "comment on", or "close" a ticket

- **Tick**: change `- [ ]` to `- [x]` on each acceptance criterion the work met.
- **Relabel**: rewrite the `Status:` line with the new role, such as `Status: ready-for-human`.
- **Comment**: append a dated note under `## Comments`.
- **Close**: append a note under `## Comments` that names the commit, then set `Status: closed`. A ticket that lists a closed ticket under `Blocked by` is no longer blocked by it.

## Wayfinding operations

Used by `/pmatt-stack:wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/<effort>/map.md`, holding the Destination, Notes, Decisions so far, Not yet specified, and Out of scope sections.
- **Child ticket**: `.scratch/<effort>/decisions/NN-<slug>.md`, numbered from `01`, with the question in the body. Decision tickets stay out of `issues/`, where `to-tickets` writes build tickets for the same effort. A `Type:` line records the ticket type (`research`, `prototype`, `grilling`, or `task`). A `Status:` line records `claimed` or `resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/decisions/` for files that are open, unblocked, and unclaimed. The lowest number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist and link) to Decisions so far in `map.md`.
