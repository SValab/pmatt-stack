---
name: create-verification-skill
description: "Generates a project-local verify-<app> skill that drives the real app the way a user does and captures evidence, for any language, framework, or platform. Use when a project has no scripted way to prove UI, CLI, or service behavior, when the user asks for a verify or control skill for this repo, or when a step needs a verify-<app> skill that does not exist."
---

# Create a verification skill

Every serious project needs a scripted way to drive the real app and prove behavior: launch it, exercise a feature the way a user would, and capture evidence. This skill generates that as a project-local skill (`.claude/skills/verify-<app>/`) tailored to the repo. You write the generator's output for the next agent, not for a human: it will be read cold, mid-task, by an agent that has never seen the app.

The generated `verify-<app>` skill is how every other skill in this plugin drives the app. A skill that needs to drive a UI or a CLI calls it. When a project has no `verify-<app>` skill, the calling skill says so, offers this skill, and never claims a pass.

The work splits between two skills. `verify-<app>` owns running the app: launch, health check, drive, and cleanup, through one **harness** that agents and scripts share. The `feature-map` skill owns what the app does: features, rules, outcomes, evidence, and the **actions** (saved `navigate` and `check` scripts) that prove each feature on the running app. Actions load the `verify-<app>` harness, so a feature is proven the same way every time.

The repo needs the `feature-map` skill at `.claude/skills/feature-map/`. When it is missing, say so, stop after step 2, and tell the user to install `feature-map` and run this skill again.

## 1. Interview the repo, not the user

Answer these from the codebase and only ask the user what you cannot observe:

- **Surface:** what does a user actually touch? A web UI, a CLI/TUI, a desktop app, an API, a mobile app, a library? A repo can have several; pick the primary one and note the rest.
- **Run:** how does the app start locally? Prefer the repo's own documented dev command (package scripts, Makefile, README quickstart). Note ports, env vars, seed data, auth.
- **Drive:** how can a Node.js script drive it? Actions are Node.js modules, so every recipe below is a script, not an agent's tool call. Existing harnesses first: Playwright or Cypress specs, expect scripts, PTY helpers, curl-able endpoints, a debug port. Only then pick a generic recipe:
  - **Web UI or Electron:** Playwright, through the repo's own Playwright or CDP setup when it has one. Otherwise add `playwright` as a dev dependency. An agent may still look at a page with the built-in browser (the `mcp__Claude_Browser__*` tools) for a one-off check. In the generated skill, tell the next agent to load the `built-in-browser` skill before its first such look, if its session lists that skill.
  - **CLI or TUI:** a PTY harness. On Windows, `tmux` needs WSL, so in Git Bash prefer the repo's own expect-style helper or a small `node-pty` script.
  - **Service:** plain HTTP with `fetch`.
- **Observe:** what evidence can be captured? Screenshots, terminal transcripts, response bodies, logs, exit codes, DB state.
- **Isolate:** can two instances run side by side (ports, data dirs, profiles)? If not, say so in the generated skill: refusing to double-drive a shared instance beats corrupting the user's session.

If the checkout doesn't build or start as-is, fix that first (or report it precisely) before generating; a skill written against a broken base teaches wrong steps. When an irrelevant missing asset blocks startup (a static dir the API never serves, a sample config), the generated skill may create it, clearly marked as verification scaffolding, and remove it in cleanup.

## 2. Generate the skill and its harness

### The harness

Write `.claude/skills/verify-<app>/harness/index.js`, one Node.js module. Read `.claude/skills/feature-map/references/actions.md`, section "The harness", and implement every part it lists: the `navigate(fn)` and `check(fn)` wrappers with `ctx`, `ctx.runDir`, `ctx.record()`, `version()`, `forbid()`, and cleanup. The harness also exports three functions for agents:

- `launch()` starts the app from an empty data dir and resolves once the app is usable, with migrations and seed data applied. Usable means more than answering requests. A database health check can pass while its init scripts still run. It records the PID of what it started.
- `doctor()` is read-only. It checks that the process is up, the build is the right one, the port is ours, and auth works. It resolves to the commit the instance serves, or throws an error that names what failed.
- `stop()` stops only what `launch()` started. On Windows, `taskkill //PID <pid> //T //F` from Git Bash stops the process tree. `stop()` leaves evidence and run folders in place.

`version()` returns the commit from `doctor()`, so a run and `doctor()` never disagree about the commit. Ship a small `harness/cli.js` so an agent can run `node .claude/skills/verify-<app>/harness/cli.js launch|doctor|stop` from Git Bash.

### The skill

Write `.claude/skills/verify-<app>/SKILL.md` with YAML frontmatter (`name: verify-<app>` and a `description` that names the app, the surface, and when to reach for it — without frontmatter the skill never registers) and these sections, each grounded in what the interview actually found (no placeholders left):

- **Launch:** the `cli.js launch` command and how to tell the app is ready (a log line, a prompt). Start a long-lived server as a background Bash run. For a short-lived CLI or TUI there is no server to keep alive: launch means build the binary (or install deps) once, then start each drive in its own isolated PTY session. Name the environment variable that points action scripts at the harness, such as `VERIFY_<APP>_HARNESS`, and the `export` line that sets it.
- **Doctor:** the `cli.js doctor` command. An agent runs it before the first drive, after any failed drive, and whenever anything looks off.
- **Drive:** the harness recipe with real selectors and commands from this repo, not examples. Prefer stable handles (ARIA labels, data attributes, prompt strings, route paths) over coordinates and tab order. Point to the feature map for what to drive: `fmap find` names the action for a feature, and `fmap action run` runs it.
- **Evidence:** proof lives in fmap run folders. Set `FMAP_WORK=.scratch/verify-<app>/` so they sit in the repo's ignored scratch area. State the proof standards: exercise the real user path, not internal setters or test-only endpoints; capture the action and the resulting state, not just the final screen; verify side effects (files written, rows inserted, messages sent) alongside what's visible; mocks only where a production seam already isolates the external system. When the safe path is a dry-run or test mode, verify what it actually skips by observing (files, network, git refs) rather than trusting its name: some dry-runs still touch the network or open a browser.
- **Cleanup:** the `cli.js stop` command. Kill what you started, by PID, never by process name. Cleanup removes instances and scratch state and keeps the run folders, because fmap deletes old ones itself.
- **Gotchas:** traps that waste or invalidate a run, such as a key that types into a focused field, a debounce, or a precondition the seed data lacks. For a feature that depends on a component outside this repo, such as another team's service, the harness fakes that component at its seam. Name the fake, what it cannot prove, and where the real component lives.

Then add one line to the repo's `CLAUDE.md`, or to `AGENTS.md` when the repo keeps its agent rules there: "Run the product with the `verify-<app>` skill." The `feature-map` skill reads that line to find how to run the product.

## 3. Seed the feature map

Call the Skill tool with `feature-map`, and run its Explore mode with `fmap explore start --runtime "verify-<app> skill"`. Scope the run to the top 3-5 user-facing features you found in routes, commands, menus, or docs, with a budget of 5 tasks. Explore's own start-of-session steps run `fmap init` when the repo has no map. Explore writes each feature in business language, with its entry points, rules, and outcomes, and writes an action for each feature it gets working.

When the seed data lacks a precondition that a feature needs, the run fails. Record the reason in the `verify-<app>` skill's Gotchas and leave the action's `check` as strict as the outcome requires. The map is now the repo's maintained verification source. A proof that drives one convenient entry point is incomplete when the feature lists others.

## 4. Prove the generated skill before handing it over

Run its own instructions end to end once:

1. Launch, then doctor.
2. Pick one action that section 3 wrote, or write one on the harness for one mapped feature. Accept it with `fmap action accept`, a `--bad-input` taken from one of the feature's rules, and a `--proves` sentence. Acceptance shows the check can fail as well as pass.
3. Import the good input run, the run that must pass, with `fmap import <run folder>`.
4. Stop, then confirm the run folders still exist under `.scratch/verify-<app>/`. A cleanup that eats the proof fails this step.
5. Run `fmap validate` until it reports no errors.

Fix what fails, and run `stop` after every failed iteration too, so broken attempts don't strand processes and ports. A generated skill that was never executed is a draft, not a deliverable. If you proved it in a stand-in for the real target (a container in place of a fresh VM, a local stack in place of a remote one), list every setup step the stand-in did that the target will not. Those steps stay unverified until a run on the real target covers them.

## 5. Offer the maintenance loop

Tell the user that `/pmatt-stack:maintain-verification-skill` keeps the harness working and re-runs every action. Also tell them that it first runs the `feature-map` skill's Synchronize mode, which brings the map up to date after source changes. Suggest a cadence only if the user asks.
