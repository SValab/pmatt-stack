---
name: setup-pmatt-stack
description: Configure this repo for pmatt-stack once, with its issue tracker, triage labels, domain doc layout, scope record, and an optional verification skill.
disable-model-invocation: true
---

# Setup pmatt-stack

On Codex, read [`codex.md`](../pmatt-rules/codex.md) in the `pmatt-rules` skill first.

Scaffold the per-repo configuration that the planning, triage, and building skills read at run time:

- **Issue tracker**: where specs and tickets live. Local markdown under `.scratch/`, GitHub, or GitLab.
- **Labels**: the strings for the seven triage roles (two category roles and five state roles), and the `wayfinder:*` labels.
- **Domain docs**: where `GLOSSARY.md` and ADRs live, and the rules for reading them.
- **Scope record**: who uses the project, how many processes run it, where it runs, and what is out of scope. Reviewers raise no finding about a case it rules out.

This is a prompt-driven skill, not a script. Explore, present what you found, confirm with the user, then write.

## Process

### 1. Explore

Look at the repo's starting state. Read what exists rather than assuming. Check each of these:

- `git remote -v` and `.git/config`: is there a GitHub or GitLab remote?
- `CLAUDE.md` and `AGENTS.md` at the repo root: does either exist, and does either already hold an `## Agent skills` section?
- `GLOSSARY.md` and `GLOSSARY-MAP.md` at the repo root, and the legacy `CONTEXT.md` and `CONTEXT-MAP.md`. If a legacy file exists, offer to `git mv` it to its `GLOSSARY` name and use the new name in `docs/agents/domain.md`.
- `docs/adr/` and any `src/*/docs/adr/` folders.
- `docs/agents/`: does this skill's earlier output already exist?
- `.scratch/`: a sign that local-markdown tickets are already in use. When `.gitignore` does not exclude it, add `.scratch/` there: it holds temporary files only, per `pmatt-rules`.
- A `verify-*` skill in `.claude/skills/`, or another harness that drives the real app.
- The `feature-map` skill at `.claude/skills/feature-map/`, and a map at `.feature-map/`.
- [Bounded contexts](https://martinfowler.com/bliki/BoundedContext.html), in the DDD sense. Almost every repo has just one.
- Hub signals: the repo holds little or no product code, and its docs or a list file of repos, such as a `.tsv` or `.json`, name other git repos that hold the code. A hub is where work starts for code that lives in those repos.

### 2. Present findings and ask

Summarise what is present and what is missing. Then take the sections in order. Ask about one section, get its answer, then move to the next. Lead each section with the recommended answer so the user can accept it in a word. Skip a section that exploration already settled.

**Section A: Issue tracker.**

> The issue tracker is where specs and tickets live for this repo. `to-spec`, `to-tickets`, `triage`, `wayfinder`, `implement`, and `implement-spec` read from it and write to it. They need to know whether to write a markdown file under `.scratch/`, call `gh issue create`, or call `glab issue create`.

Recommend **Local markdown** unless the user says otherwise:

- **Local markdown**: tickets live as files under `.scratch/<feature>/` in this repo. `.gitignore` excludes `.scratch/`, so the tickets stay in this checkout only, and a worktree does not see them. Say so.
- **GitHub**: tickets live in the repo's GitHub Issues, through the `gh` CLI.
- **GitLab**: tickets live in the repo's GitLab Issues, through the [`glab`](https://gitlab.com/gitlab-org/cli) CLI.
- **Other** (Azure DevOps, Jira, Linear): ask the user to describe the workflow in one paragraph, and record it as prose.

Record the choice in `docs/agents/issue-tracker.md`. The GitHub and GitLab templates carry a "PRs as a request surface" flag, set to **no**. Leave it and don't raise it. A user who wants external PRs in the triage queue can change the flag later.

A GitHub or GitLab tracker needs a reachable repo. When the user picks one and no remote points at that host, get the repo URL from them and wire it up (`git init` if needed, `git remote add origin <url>`) before going further. This step is done when `gh repo view` or `glab repo view` prints the project from inside this folder. If the command fails, stop and tell the user what is missing.

**Section B: Triage labels.** Ask exactly one question:

> Do you want to keep the default triage labels? (recommended: **yes**)

The defaults are the seven roles, each label equal to its name: the category roles `bug` and `enhancement`, and the state roles `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. On **yes**, write them as they are. Collect overrides only on **no**, so `triage` applies the existing labels instead of creating duplicates. A user usually answers no because the tracker already uses other names, such as `bug:triage` for `needs-triage`.

**Section C: Domain docs.** Default to **single-context**: one `GLOSSARY.md` and `docs/adr/` at the repo root. It fits almost every repo, so write it without asking. Offer **multi-context** (a root `GLOSSARY-MAP.md` that points to one `GLOSSARY.md` per context) only when exploration found several bounded contexts, and then confirm which layout the user wants.

**Section D: Workspace.** When exploration found hub signals, or the user calls this repo a hub, ask the question below. Otherwise, skip this section.

> Is this repo a hub, where work starts for code that lives in other repos? (recommended: **yes**)

On **yes**, fill each column of the code repos table in [workspace.md](./workspace.md). Take each value from what exploration found, and ask the user only for what you could not observe: base branches, branch naming rules, and where PRs go. When the project already keeps the repo list in a file, replace the table with one line that names that file, rather than copying the list. Add `.worktrees/` to this repo's `.gitignore`. Write nothing into any code repo.

**Section E: Scope record.** Ask the four questions in [scope.md](./scope.md) in one message: who uses the project, how many processes run it, where it runs, and what is out of scope. Lead each with the answer that exploration suggests, such as "one developer, one process, on their own machine" for a local tool. When `docs/agents/scope.md` already exists, show it and ask only what changed.

> Reviews raise no finding about a case this record rules out, so a short, honest answer spares each review a ticket.

### 3. Confirm and edit

Show the user a draft of:

- the `## Agent skills` block for the instruction file (see step 4),
- `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md`, and `docs/agents/scope.md`,
- `docs/agents/workspace.md`, when the repo is a hub.

Let them edit before you write.

### 4. Write

**Pick the instruction file.** If `CLAUDE.md` exists, edit it. Otherwise, if `AGENTS.md` exists, edit it. If neither exists, recommend creating `CLAUDE.md`, because Claude Code reads it, and confirm with the user. Never create one of the two when the other already exists.

If an `## Agent skills` block already exists, update it in place rather than appending a duplicate. Don't touch the sections around it.

The block:

```markdown
## Agent skills

### Issue tracker

[one-line summary of where tickets live]. See `docs/agents/issue-tracker.md`.

### Triage labels

[one-line summary of the label vocabulary]. See `docs/agents/triage-labels.md`.

### Domain docs

[one-line summary of the layout: "single-context" or "multi-context"]. See `docs/agents/domain.md`.

### Scope

[one-line summary of who uses the project and where it runs]. Reviews raise no finding about a case that `docs/agents/scope.md` rules out.

### Workspace

This repo is a hub. The code lives in the code repos that `docs/agents/workspace.md` lists. Every skill that touches code, branches, worktrees, or PRs follows that file.
```

Write the `### Workspace` part only for a hub. On GitLab, end the `### Issue tracker` summary with: "Write merge request (MR) descriptions with the `pr` skill."

**Write the docs files** from the seed templates in this skill's folder:

- [issue-tracker-local.md](./issue-tracker-local.md): local-markdown tracker
- [issue-tracker-github.md](./issue-tracker-github.md): GitHub tracker
- [issue-tracker-gitlab.md](./issue-tracker-gitlab.md): GitLab tracker
- [triage-labels.md](./triage-labels.md): label mapping
- [domain.md](./domain.md): domain doc rules and layout
- [scope.md](./scope.md): who uses the project, how many processes run it, where it runs, and what is out of scope
- [workspace.md](./workspace.md): the code repos of a hub, and where their worktrees, branches, PRs, and feature maps go

For an "Other" tracker, write `docs/agents/issue-tracker.md` from scratch, from the user's description. Give it the same four sections the templates have: conventions, what "publish to the issue tracker" means, what "file on the backlog" means, and what "fetch the relevant ticket" means.

**Create the labels** on GitHub or GitLab when the tracker lacks them: each configured triage label, plus `wayfinder:map`, `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, and `wayfinder:task`. Use `gh label create <name>` or `glab label create --name <name>`. A local tracker needs no labels.

### 5. Offer a verification skill

If the repo has no app that starts yet, as in a new project, make no offer. `create-verification-skill` must launch the app to prove what it writes. Tell the user that `implement-spec` creates the verification skill once the app first starts, and move on.

If exploration found no `verify-*` skill and no other harness that drives the real app, offer once: "Do you want a project verification skill, so agents can drive the app the way a user does and prove a change works? I can generate one with `create-verification-skill`, which also seeds a feature map of what the app does." On yes, check for the `feature-map` skill. If it is missing, tell the user to install `feature-map` first, because `create-verification-skill` needs it. Otherwise, call the Skill tool with `pmatt-stack:create-verification-skill`. On no, move on and don't repeat the offer.

If the code holds a race, an invariant, or a retry path that tests rarely reach, mention once that `/pmatt-stack:create-formal-verification-skill` can prove such a property. It is user-invoked, so the user types it.

### 6. Done

Tell the user the setup is complete. They can edit `docs/agents/*.md` directly later. Re-run this skill only to switch trackers or start over.
