# The facts file

Copy everything below the horizontal line to `docs/agents/machines.md`, and fill it in with the user. Ask which machines there are, which one leads, and what a headless job may do. Find out the rest over SSH. The JSON block takes these keys:

| Key | What it holds |
|---|---|
| `jobs` | The folder that holds one folder per job, relative to the project folder. Keep it out of the temp folder and out of git |
| `claude` | The command that runs a headless session, with the permission mode the user chose |
| `repos` | Each code repo, by its folder name in the project folder. `prepare` is a command, such as the install, that runs in the worktree with Git Bash before each job |
| `machines` | Each machine by name. The lead has no `ssh`. Each worker has `ssh`, the host name that SSH reaches without a password |
| `maxJobs` | How many jobs run at once on that machine. On the lead, reviews and test suites count too |
| `slots` | Each thing the machine's jobs share, and how many of it there are |
| `hub` | The project folder's path on a worker. Set it only when that path differs from the lead's |
| `env` | Environment variables for every job. Use it when a command falls back to something real while a variable is unset, such as a developer's own database. Set that variable to a safe value, or to one that makes the command fail |
| `session` | The start of the name of a Remote Control session on that machine, which starts jobs for the lead. Set it only when a job cannot start over SSH |

A worker needs Node, Git, Claude Code signed in, this plugin, and a clone of each repo in the project folder. Test each new machine with one small real job that installs, runs a test, and commits. On Windows, a standard account over SSH can fail that test, because Windows refuses to follow the folder links that `pnpm` makes in that account's SSH session. An administrator account does not have the problem. A `session` avoids it too, but auto mode there can refuse a start that comes only from a message, until the user approves it in that session.

---

# Machines

The machines that can take jobs from a session in this project. The `multi-machine` skill in `pmatt-stack` says how to send, wait for, and bring back a job, and its scripts read the block below.

```json
{
  "jobs": ".setup/jobs",
  "claude": ["claude", "-p", "--agent", "pmatt-stack:pmatt-worker", "--permission-mode", "auto", "--permission-prompts", "none"],
  "repos": { "app": { "prepare": "npm ci" } },
  "machines": {
    "LEAD-PC": { "maxJobs": 3 },
    "WORKER-PC": { "ssh": "worker", "maxJobs": 6, "slots": { "stack": 1 } }
  }
}
```

## Which machine takes a job

[One line for each machine: the work it gets first, and the work it never gets.]

## Limits on each machine

[Data that must not leave a machine, services a job must not touch, checks that fail there and why.]
