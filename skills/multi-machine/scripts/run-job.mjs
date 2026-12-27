import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";

const here = import.meta.dirname;
const job = JSON.parse(readFileSync(join(here, "job.json"), "utf8"));
const out = join(here, "out");
const started = Date.now();
if (existsSync(join(here, "started.json"))) throw new Error(`${job.name} was started before. Send the work again under a new job name.`);
mkdirSync(out);
writeFileSync(join(here, "started.json"), JSON.stringify({ pid: process.pid, machine: hostname(), at: new Date(started).toISOString() }));

const attempt = (args, cwd) => {
  const run = spawnSync("git", ["-c", "core.longpaths=true", ...args], { cwd, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 28 });
  return { ok: run.status === 0, text: run.stdout?.trim() ?? "", error: run.stderr?.trim() || run.error?.message };
};
const git = (args, cwd) => {
  const run = attempt(args, cwd);
  if (!run.ok) throw new Error(`git ${args.join(" ")}: ${run.error}`);
  return run.text;
};

const checkOut = () => {
  const { repo, branch, worktree, sha } = job.code;
  if (existsSync(join(here, "send.bundle"))) git(["fetch", "-q", join(here, "send.bundle"), `+refs/transfer/${job.name}:refs/transfer/${job.name}`], repo);
  if (!existsSync(worktree)) {
    const known = attempt(["rev-parse", "-q", "--verify", `refs/heads/${branch}`], repo).ok;
    git(["worktree", "add", "-q", ...(known ? [worktree, branch] : ["-b", branch, worktree, sha])], repo);
  }
  if (attempt(["merge-base", "--is-ancestor", sha, "HEAD"], worktree).ok) return;
  if (git(["status", "--porcelain"], worktree)) throw new Error(`${worktree} has uncommitted work, so it cannot move to ${sha}`);
  git(["merge", "-q", "--ff-only", sha], worktree);
};

const prepare = () => {
  const gitBash = "C:/Program Files/Git/bin/bash.exe";
  const log = openSync(join(out, "prepare.log"), "w");
  const run = spawnSync(existsSync(gitBash) ? gitBash : "bash", ["-c", job.code.prepare], { cwd: job.code.worktree, stdio: ["ignore", log, log], windowsHide: true });
  if (run.status !== 0) throw new Error(`prepare failed: ${readFileSync(join(out, "prepare.log"), "utf8").slice(-1500)}`);
};

const work = () => {
  const [command, ...args] = job.claude;
  const run = spawnSync(command, [...args, "--add-dir", job.hub, "--output-format", "stream-json", "--verbose"], {
    cwd: job.code?.worktree ?? job.hub,
    env: { ...process.env, ...job.env },
    stdio: [openSync(join(here, "brief.md"), "r"), openSync(join(here, "claude.jsonl"), "w"), openSync(join(here, "claude.err"), "w")],
    windowsHide: true,
  });
  const lines = readFileSync(join(here, "claude.jsonl"), "utf8").trim().split("\n");
  const last = lines.map((line) => { try { return JSON.parse(line); } catch { return {}; } }).findLast((line) => line.type === "result");
  if (!last) throw new Error(`claude ended with ${run.status ?? run.error?.message} and no result: ${readFileSync(join(here, "claude.err"), "utf8").slice(-1500)}`);
  return { ok: !last.is_error, text: last.result ?? "", denied: (last.permission_denials ?? []).map((denial) => `${denial.tool_name}: ${JSON.stringify(denial.tool_input).slice(0, 300)}`) };
};

const bringOut = () => {
  if (existsSync(join(here, "report.md"))) cpSync(join(here, "report.md"), join(out, "report.md"));
  for (const folder of [job.hub, job.code?.worktree ?? job.hub]) {
    for (const path of job.collect) if (existsSync(join(folder, path))) cpSync(join(folder, path), join(out, "files", path), { recursive: true });
  }
  if (!job.code || !existsSync(job.code.worktree)) return {};
  const { worktree, branch, sha } = job.code;
  const head = git(["rev-parse", "HEAD"], worktree);
  if (git(["rev-list", `${sha}..${head}`], worktree)) git(["bundle", "create", "-q", join(out, "back.bundle"), `refs/heads/${branch}`, `^${sha}`], worktree);
  return { head, uncommitted: git(["status", "--porcelain"], worktree) };
};

const releaseSlots = () => {
  for (const [resource, count] of Object.entries(job.slots)) {
    for (let number = 1; number <= count; number += 1) {
      const slot = join(dirname(here), ".slots", `${resource}-${number}`);
      try {
        if (JSON.parse(readFileSync(join(slot, "owner.json"), "utf8")).job === job.name) rmSync(slot, { recursive: true });
      } catch {}
    }
  }
};

const publish = (ended) => {
  writeFileSync(join(out, "result.part"), JSON.stringify(ended, null, 1));
  renameSync(join(out, "result.part"), join(out, "result.json"));
};

let result = { ok: false, text: "", denied: [] };
try {
  if (job.code) checkOut();
  if (job.code?.prepare) prepare();
  result = work();
} catch (error) {
  result.text = error.message;
}
try {
  Object.assign(result, bringOut());
} catch (error) {
  result = { ...result, ok: false, text: `${result.text}\nThe work was not brought out: ${error.message}` };
}
releaseSlots();
result.minutes = Math.round((Date.now() - started) / 6000) / 10;
publish(result);
console.log(`${job.name}: ${result.ok ? "done" : "failed"} in ${result.minutes} min`);
process.exitCode = result.ok ? 0 : 1;
