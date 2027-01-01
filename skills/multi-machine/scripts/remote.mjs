import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, statSync, statfsSync } from "node:fs";
import { availableParallelism, freemem, totalmem } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const LEASE_MARGIN_MS = 60_000;
const given = process.argv[2];
const request = JSON.parse(given.endsWith(".json") ? readFileSync(given, "utf8") : Buffer.from(given, "base64").toString("utf8"));
const read = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
};
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
};
const limitOf = (folder) => read(join(folder, "limit.json"))?.until;
const quietFor = (folder) => {
  if (limitOf(folder)) return 0;
  const times = ["claude.jsonl", "out/output.log", "started.json", "job.json"].filter((file) => existsSync(join(folder, file))).map((file) => statSync(join(folder, file)).mtimeMs);
  return Math.round((Date.now() - Math.max(...times)) / 60_000);
};
const stateOf = (folder) => {
  if (existsSync(join(folder, "out", "result.json"))) return "ended";
  const { leaseMs } = read(join(folder, "job.json")) ?? {};
  const heardAt = statSync(join(folder, "heard"), { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (leaseMs && Date.now() - heardAt > leaseMs + LEASE_MARGIN_MS) return "died";
  const start = read(join(folder, "started.json"));
  if (!start) return "not started";
  return alive(start.pid) ? "running" : "died";
};
const git = (args, cwd) => {
  const run = spawnSync("git", ["-c", "core.longpaths=true", ...args], { cwd, encoding: "utf8", windowsHide: true });
  if (run.status !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr || run.error?.message}`);
  return run.stdout.trim();
};
const [dockerCommand, ...dockerArgs] = JSON.parse(process.env.MULTI_MACHINE_DOCKER ?? '["docker"]');
const docker = (...args) => {
  const run = spawnSync(dockerCommand, [...dockerArgs, ...args], { encoding: "utf8", windowsHide: true, timeout: 120_000 });
  return { ok: run.status === 0, out: (run.stdout ?? "").trim(), error: (run.stderr || run.error?.message || "").trim() };
};
const removeImages = (patterns) => {
  const found = docker("image", "ls", ...patterns.flatMap((pattern) => ["--filter", `reference=${pattern}`]), "--format", "{{.Repository}}:{{.Tag}}");
  if (!found.ok) return { removed: 0, kept: [found.error] };
  const kept = [];
  const names = [...new Set(found.out.split(/\r?\n/).filter(Boolean))];
  for (const name of names) {
    const { ok, error } = docker("image", "rm", name);
    if (!ok) kept.push(error);
  }
  return { removed: names.length - kept.length, kept };
};
const existing = (folder) => (existsSync(folder) ? folder : existing(dirname(folder)));
const GB = (bytes) => Math.round(bytes / 2 ** 30);

const actions = {
  check: ({ jobs, repos }) => {
    const folders = existsSync(jobs) ? readdirSync(jobs).filter((name) => existsSync(join(jobs, name, "job.json"))) : [];
    const disk = statfsSync(existing(jobs));
    const slots = existsSync(join(jobs, ".slots")) ? readdirSync(join(jobs, ".slots")).map((slot) => ({ slot, job: read(join(jobs, ".slots", slot, "owner.json"))?.job })) : [];
    const needs = (name) => read(join(jobs, name, "job.json"))?.needs ?? slots.find(({ job }) => job === name)?.slot.replace(/-\d+$/, "");
    return {
      cores: availableParallelism(),
      freeGB: GB(freemem()),
      memoryGB: GB(totalmem()),
      diskGB: GB(disk.bavail * disk.bsize),
      jobs: folders.map((name) => ({ name, state: stateOf(join(jobs, name)), quiet: quietFor(join(jobs, name)), limit: limitOf(join(jobs, name)), needs: needs(name), isCommand: Boolean(read(join(jobs, name, "job.json"))?.leaseMs) })).filter((job) => job.state !== "ended"),
      slots: slots.map(({ slot, job }) => `${slot}: ${job ?? "waiting"}`),
      repos: Object.fromEntries(Object.entries(repos).map(([name, path]) => [name, existsSync(path) ? git(["log", "-1", "--format=%h %D"], path) : "missing"])),
    };
  },
  has: ({ hub, paths, repo }) => ({
    absent: paths.filter((path) => !existsSync(join(hub, path))),
    branches: repo ? git(["for-each-ref", "--format=%(refname:lstrip=2) at %(objectname)", "refs/heads"], repo).split("\n") : [],
  }),
  wait: async ({ folder, quietMinutes }) => {
    if (!existsSync(join(folder, "job.json"))) return { state: "never sent" };
    for (;;) {
      const state = stateOf(folder);
      const quiet = quietFor(folder);
      if (state === "ended" || state === "died" || quiet >= quietMinutes) return { state, quiet };
      await sleep(5000);
    }
  },
  clean: ({ folder, repo, worktree, branch, head, images = [] }) => {
    if (stateOf(folder) === "running") throw new Error("the job is still running");
    if (worktree && existsSync(worktree)) {
      const now = git(["rev-parse", "HEAD"], worktree);
      if (now !== head) throw new Error(`${worktree} is at ${now}, and the lead has ${head}. Bring the newer work back first.`);
      const work = git(["status", "--porcelain"], worktree);
      if (work) throw new Error(`${worktree} has uncommitted work:\n${work}`);
      // Not `git worktree remove`: git 2.56 on Windows exits 0 but leaves a worktree that holds a junction on disk.
      rmSync(worktree, { recursive: true, maxRetries: 5, retryDelay: 1000 });
      git(["worktree", "prune"], repo);
      git(["branch", "-q", "-D", branch], repo);
    }
    const removedImages = images.length ? removeImages(images) : undefined;
    rmSync(folder, { recursive: true });
    return { state: "removed", images: removedImages };
  },
};

try {
  console.log(JSON.stringify(await actions[request.action](request)));
} catch (error) {
  console.log(JSON.stringify({ error: error.message }));
}
