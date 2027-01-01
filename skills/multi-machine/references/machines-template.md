# The facts file

## Set up the facts file

1. **Look first.** Read the host names in `~/.ssh/config`, and what the project says about its install command, ports, and local databases.
2. **Ask the user**, in one message, with your suggestion for each answer:
   - Which machines may take jobs for this project, and which one is the main machine, where the lead always runs? Does another project already have a facts file to start from?
   - In which order do the machines take tickets? The user names every machine in order, or answers "any", which puts the highest specs first: the most cores, then the most memory.
   - How many jobs may each machine run at once, and which work should it never get?
   - Which permission mode may a headless job use?
   - Which data, services, or accounts must a job never touch?
3. **Write the file.** Copy everything below the horizontal line to `docs/agents/machines.md`, and fill it in. Take cores, memory, and disk space from `machine.mjs check`, read the processor's name on each machine, and never ask the user for them. When the user gave no job count, suggest one from what `check` prints.
4. **Prepare each worker.** A worker needs Node, a Git that has `git hook list`, Claude Code signed in, this plugin, and a clone of each repo in the project folder. Tell the user what is missing, and ask before you install anything there.
5. **Prove each worker** with one small real job that installs, runs a test, and commits. Until that job comes back, give the machine no other work.

When the project folder is itself the repo, name it `"."` in `repos`, and pass `--repo .` to `run`. Add `/.setup/`, `/.worktrees/`, and `/docs/agents/machines.md` to `.git/info/exclude` on every machine. These lines keep the job folders and the names of the user's machines out of the repo's history.

## The JSON keys

The JSON block takes these keys:

| Key | What it holds |
|---|---|
| `jobs` | The folder that holds one folder per job, relative to the project folder. Keep it out of the temp folder and out of git |
| `claude` | The command that runs a headless session, with the permission mode the user chose |
| `repos` | Each code repo, by its folder name in the project folder, or `"."` for the project folder itself. `prepare` is a command, such as the install, that runs in the worktree with Git Bash before each job. `prepareReads` lists the tracked files that `prepare` depends on, as git pathspecs, such as `["package-lock.json", "*package.json"]`. With the list, a new commit makes `exec` run `prepare` again only when one of these files changed. Without it, every new commit does. Name every file that can change the result, such as lockfiles, manifests, patches, and files with tool versions: with a file missing from the list, a command can run on old packages. `images` lists the names of the Docker images that a worktree builds, such as `["app-*:{worktree}"]`, so that `clean --worktree` removes them. `{worktree}` stands for the worktree's folder name in the form of an image tag. A name can hold `*` and `[0-9]`. End it so that it cannot match a longer worktree name: `{worktree}-*` also matches the images of `{worktree}-2` |
| `priority` | The order in which the machines take tickets: a list that names each machine once, the lead included, or `"any"` for the highest specs first. `machine.mjs place` refuses to run without it |
| `machines` | Each machine by the name that `hostname` prints on it. The lead has no `ssh`. Each worker has `ssh`, the host name that SSH reaches without a password |
| `maxJobs` | How many jobs run at once on that machine. A command that `exec` runs there counts as one. On the lead, reviews and test suites count too |
| `minFreeGB` | How much free memory the machine needs before it takes one more job. Leave it out when any amount will do |
| `slots` | Each thing the machine's jobs share, and how many of it there are |
| `hub` | The project folder's path on a worker. Set it only when that path differs from the lead's |
| `env` | Environment variables for every job. Use it when a command falls back to something real while a variable is unset, such as a developer's own database. Set that variable to a safe value, or to one that makes the command fail |
| `session` | The start of the name of a Remote Control session on that machine, which starts jobs for the lead. Set it only when a job cannot start over SSH |

On Windows, the job in step 5 can fail when it runs over SSH in a standard account, because Windows refuses to follow the folder links that `pnpm` makes in that account's SSH session. An administrator account does not have the problem. A `session` avoids it too, but auto mode there can refuse a start that comes only from a message, until the user approves it in that session.

---

# Machines

The machines that can take jobs from a session in this project. The `multi-machine` skill in `pmatt-stack` says how to send, wait for, and bring back a job, and its scripts read the block below.

```json
{
  "jobs": ".setup/jobs",
  "claude": ["claude", "-p", "--agent", "pmatt-stack:pmatt-worker", "--permission-mode", "auto", "--permission-prompts", "none"],
  "repos": { "app": { "prepare": "npm ci", "prepareReads": ["package-lock.json", "package.json"] } },
  "priority": ["LEAD-PC", "WORKER-PC"],
  "machines": {
    "LEAD-PC": { "maxJobs": 3 },
    "WORKER-PC": { "ssh": "worker", "maxJobs": 6, "slots": { "stack": 1 } }
  }
}
```

## Specs

[One row for each machine, in the order of `priority`: processor, cores, memory, and disk.]

## Which machine takes a job

`machine.mjs place` shares the tickets out by the block above.

[One line for each machine that never gets some kind of work, and why.]

## Limits on each machine

[Data that must not leave a machine, services a job must not touch, checks that fail there and why.]
