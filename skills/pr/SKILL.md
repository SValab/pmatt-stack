---
name: pr
description: PR template and the commit and stack mechanics for opening a pull request. Use when writing or editing a PR body, opening a PR, or shaping commits and stacked PRs for review.
metadata:
  credits:
    skill: show-me
    author: Dex Horthy
    organisation: Humanlayer
    url: "https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md"
---

# PR

Call the Skill tool with `pmatt-stack:pmatt-rules` before anything else.

A PR body is a one-minute briefing for a reviewer who has the diff. It says why the change exists, shows its shape, proves it works, and says how dangerous it is to merge.

## Steps

1. **Commits.** Commit liberally while you work. Before you open the PR, rebase into small, ordered commits. Each commit is a future PR: landable on its own, and ordered to tell the story. A bug fix is the one exception: its failing regression test is a commit just below the fix, and the two land in the same PR. When a fix belongs in the commit you just made, amend that commit. When the fix is separable, make a new commit. Do not restate the subject in the commit body. Write each commit message to a file with the Write tool, then run `git commit -F <file>`. When the branch ends in a feature-map Synchronize commit, leave the commits below it as they are: Synchronize recorded the commit it ran on, and a rebase replaces that commit.
2. **Title.** Use Conventional Commits, `type(scope): subject`, with no trailing period. Type is `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, or `perf`. Scope is the area. Subject is short and imperative, and names a real symbol when one carries the change, as in `fix(router): retarget the babysit trigger`.
3. **Body.** Fill the template below. Use the domain language from `GLOSSARY.md`. When the repo has `.github/pull_request_template.md`, fill its sections and put this template's content under the closest headings.
4. **Open it ready.** Write the body to `.scratch/pr/<branch>.md` with the Write tool, then run `gh pr create --title "<title>" --body-file .scratch/pr/<branch>.md`. On GitLab, use `glab mr create --title "<title>" --description "$(cat <file>)"`. Never pass `--draft`, unless a build skill such as `implement-spec` opens the PR before its checks finish and marks it ready itself. Otherwise, if a PR still opens as a draft, run `gh pr ready <number>`. Before you report the PR's status, run `gh pr view <number>`. To edit the body later, change the file and run `gh pr edit <number> --body-file <file>`.
   When the session's repo has `docs/agents/workspace.md`, that repo is a hub. Run the commit steps in the worktree of the code repo that the change touches. Keep the body file in the hub's `.scratch/pr/`. Open the PR with the command that the workspace doc names for that code repo. When one change opens PRs in several code repos, link the other PRs under **Why** in each body.
5. **Report** the PR link in full, as `https://github.com/<owner>/<repo>/pull/<number>`.

## Template

```markdown
## Why

<the problem and the approach, 1-3 short sentences>

## Summary

<the smallest visual that shows the change: diagram, diff-sketch, or tree>

## What changed

- <1-3 short bullets>
- Leaves out: <a follow-up or known gap, when there is one>

## Evidence

- **Before:** <screenshot, output, or failing test run>
  **After:** <screenshot, output, or passing test run>

## Merge danger

**Door:** <one-way or two-way>

<optional: why>

**Blast radius:** <one word>

<optional: who or what it touches, and why that is safe or risky>

## Verification

- <a real run path and its outcome>
```

Always keep Why and Merge danger. Drop any other section that has nothing to say. The body becomes the squash commit body, so keep it under about 40 lines. Put full SHAs, swarm or arena lane recitals, file-by-file checklists, and "CLEAN" verdicts in a linked artifact, not the body. When a video or screenshot proves a claim, attach it after the sections.

## Sections

Skip all preambles and keep prose brief. Write short, simple sentences with few identifiers.

### Why

State the problem and the approach. Open with the goal restatement that **pmatt-rules** requires. Leave out SHAs, rebase history, and any "based on main" preamble.

### Summary

Pick the smallest view that makes the key point clear.

- Show logic or an algorithm as pseudocode:

```text
on(save)
  if content is unchanged
    return cached result
  write new content
  return fresh result
```

- Show runtime control flow as a call tree:

```text
submitForm
  createSession
    persistPrompt
    launchAgent
  navigateToSession
```

- Show UI structure as a component tree, including the state and module seams that matter:

```text
<SessionPage> (apps/example/src/routes/session.tsx)
  useSessionEvents()
  <SessionToolbar>
    <RunSkillButton> (packages/ui)
```

- Show file responsibility or a broad refactor as a shallow file tree:

```text
src/
├── commands/       # parses user actions
├── sessions/       # owns session state
└── transport/      # sends API requests
```

- Show component interaction, control flow, or data flow with Mermaid. It renders on GitHub and GitLab:

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant Daemon
    User->>UI: choose command
    UI->>Daemon: send expanded prompt
    Daemon-->>UI: stream result
```

- Use `diff` when the point is what changes and the surrounding shape already exists. Match the diff shape to the topic.

For a component change:

```diff
 <SessionPage>
   useSessionEvents()
   <SessionToolbar>
+    <RunSkillButton />
   <SessionTimeline>
+    <SkillResultCard />
```

For a file-layout change:

```diff
 src/
 ├── commands/
+│   └── show-me.ts       # expands the slash command
 ├── sessions/
-└── transport.ts
+└── transport/
+    ├── client.ts
+    └── stream.ts
```

For a call-tree or call-stack change:

```diff
 submitForm
   createSession
     persistPrompt
+    expandSkillMention
     launchAgent
-  navigateToSession
+  navigateToSession
+    subscribeToEvents
```

For a state or control-flow change:

```diff
 on(save)
-  write content
+  if content is unchanged
+    return cached result
+  write new content
+  invalidate cache
```

- Show the whole block when most of it is new, when omitted context would hide ownership or order, or when the reviewer needs a copyable target shape:

```ts
function expandSkill(command: string): string {
  const skillName = command.slice(1);
  return `use the ${skillName} skill`;
}
```

Place each visual next to the short text it supports. Keep only the calls, files, props, states, and seams the reviewer needs. You may use one of these or several. You will rarely use all of them.

### What changed

Write one to three bullets. Name a real symbol or path only when it carries the change. Name both sides of a rename or retarget. Add a "Leaves out" bullet for a deliberate gap or follow-up.

### Evidence

Concrete proof that the change works, as a before and an after. Screenshots are the best evidence when the change is visual and the environment can take them. Execution output is next best: test results, console output. Show the exact test that now fails and passes, as pseudocode.

### Merge danger

Say whether the change is a one-way or a two-way door. You can walk back through a two-way door, but not a one-way door. A PR that is cheap to roll back is lower risk. Destructive actions and hard-to-reverse decisions are one-way doors, for example a migration, a deleted public interface, or a data format change. Judge the door by the change itself, not by your confidence in it.

The blast radius is the potential impact of the change. Consider every kind of impact, including layout shift, breakage for consumers, mobile responsiveness, data, and performance. If trunk is red, say what leaving it red costs.

### Verification

Write one to three bullets. Each bullet gives a real run path and its outcome, such as the command, the `verify-<app>` run, or the test file. For a perf change, give one primary number with its unit, as `before → after`, and link the full results.

## Stacks

Prefer five narrow PRs to one large PR. A stack is a chain of base branches:

- The root PR targets trunk. Each child branch rebases onto its parent's exact tip, and the child's PR targets the parent branch: `gh pr create --base <parent-branch> --body-file <file>`.
- To retarget a PR, run `gh pr edit <pr> --base <parent-branch>`.
- When a parent PR merges, move its child onto trunk. The Shipping playbook in `pmatt-mode` gives the steps.
- Branch from trunk only for independent work. Rebase on trunk before substantial stack work.
- Never require Graphite (`gt`).

Opening a PR does not start a babysit. Post the URL and keep building.
