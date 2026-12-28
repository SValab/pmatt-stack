import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { timesFor } from "./lease.mjs";
import { attempt, bash, git, publish } from "./shell.mjs";

const USAGE = "usage: node run-exec.mjs run | <bytes of output that the lead already has>";
const LOCK_STALE_MS = 30_000;
const START_MS = 30_000;
const KEEP_MS = 24 * 3_600_000;
const PREPARED = "multi-machine-prepared";
const here = import.meta.dirname;
const jobs = dirname(here);
const job = JSON.parse(readFileSync(join(here, "job.json"), "utf8"));
const out = join(here, "out");
const resultFile = join(out, "result.json");
const outputFile = join(out, "output.log");
const heardFile = join(here, "heard");
const onWindows = process.platform === "win32";
const { heartbeatMs, silentMs } = timesFor(job.leaseMs);

const killTree = ({ pid }) => {
  if (onWindows) return process.kill(pid, "SIGKILL");
  const { stdout } = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" });
  const processes = (stdout ?? "").trim().split("\n").map((line) => line.trim().split(/\s+/).map(Number));
  const tree = [pid];
  for (const parent of tree) tree.push(...processes.filter(([, ppid]) => ppid === parent).map(([child]) => child));
  for (const target of [-pid, ...tree]) {
    try {
      process.kill(target, "SIGKILL");
    } catch {}
  }
};

let running;
let abandoned = false;
const watchLease = () => setInterval(() => {
  if (abandoned || Date.now() - statSync(heardFile).mtimeMs <= job.leaseMs) return;
  abandoned = true;
  if (running) killTree(running);
}, heartbeatMs);

const powershell = (script, ...args) => ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(here, script), ...args]];

const startRunner = async () => {
  if (!onWindows) {
    spawn(process.execPath, [import.meta.filename, "run"], { cwd: job.hub, detached: true, stdio: "ignore" }).unref();
    return;
  }
  const [program, args] = powershell("start-outside-job.ps1", `"${process.execPath}" "${import.meta.filename}" run`);
  const [code] = await once(spawn(program, args, { cwd: job.hub, stdio: ["ignore", "ignore", "inherit"], windowsHide: true }), "exit");
  if (code !== 0) throw new Error("the run did not start");
};

const start = async (name, line, { cwd, env, log }) => {
  if (abandoned) throw new Error(`heard nothing from the lead for ${job.leaseMs / 1000} s, so ${name} did not start`);
  const script = join(here, `${name}.sh`);
  writeFileSync(script, `${line}\n`);
  const [program, args] = onWindows
    ? powershell("in-job.ps1", String(process.pid), bash, script)
    : [bash, [script]];
  running = spawn(program, args, { cwd, env, stdio: ["ignore", log, log], windowsHide: true, detached: !onWindows });
  const killerWhenThisProcessDies = onWindows ? undefined : spawn(bash, ["-c", `read -r; kill -9 -${running.pid}`], { stdio: ["pipe", "ignore", "ignore"], detached: true });
  try {
    const [code] = await once(running, "exit");
    if (!onWindows) killTree(running);
    if (abandoned) throw new Error(`heard nothing from the lead for ${job.leaseMs / 1000} s, so ${name} was ended`);
    if (onWindows && !existsSync(`${script}.started`)) throw new Error(`${name} did not start: ${readFileSync(outputFile, "utf8").slice(-1500)}`);
    return code ?? 1;
  } finally {
    killerWhenThisProcessDies?.kill();
    running = undefined;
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

const treeInUseBy = (name) => {
  if (existsSync(join(jobs, name, "out", "result.json"))) return undefined;
  try {
    const { pid, tree } = JSON.parse(readFileSync(join(jobs, name, "started.json"), "utf8"));
    return alive(pid) ? tree : undefined;
  } catch {
    return undefined;
  }
};

const isOnBranch = (tree) => existsSync(join(tree, ".git")) && attempt(["symbolic-ref", "-q", "HEAD"], tree).ok;

const takeTree = async () => {
  const lock = join(jobs, ".taking-a-worktree");
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (error) {
      if (error.code !== "EEXIST" && error.code !== "EPERM") throw error;
      if (Date.now() - (statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > LOCK_STALE_MS) rmSync(lock, { recursive: true, force: true });
      await sleep(25);
    }
  }
  try {
    const inUse = readdirSync(jobs).map(treeInUseBy);
    const treeOf = (number) => `${job.code.trees}/exec-${number}`;
    let number = 1;
    while (inUse.includes(treeOf(number)) || isOnBranch(treeOf(number))) number += 1;
    const tree = treeOf(number);
    writeFileSync(join(here, "started.json"), JSON.stringify({ pid: process.pid, tree }));
    return tree;
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
};

const deleteOldRuns = () => {
  for (const name of readdirSync(jobs).filter((entry) => entry.startsWith("exec-"))) {
    const [heard, folder] = [join(jobs, name, "heard"), join(jobs, name)].map((path) => statSync(path, { throwIfNoEntry: false }));
    const isOld = Date.now() - (heard ?? folder)?.mtimeMs > KEEP_MS;
    try {
      if (isOld) rmSync(join(jobs, name), { recursive: true, force: true });
    } catch {}
  }
};

const inGitFolder = (tree, name) => git(["rev-parse", "--path-format=absolute", "--git-path", name], tree);

const checkOut = (tree) => {
  const { repo, sha } = job.code;
  const bundle = join(here, "send.bundle");
  if (existsSync(bundle)) git(["fetch", "-q", bundle, `refs/sent/${job.name}/tip`], repo);
  const refThatTheNextBundleBuildsOn = `refs/exec/${basename(tree)}`;
  git(["update-ref", refThatTheNextBundleBuildsOn, sha], repo);
  const withoutHooks = ["-c", `core.hooksPath=${join(here, "no-hooks")}`];
  if (!existsSync(join(tree, ".git"))) {
    rmSync(tree, { recursive: true, force: true });
    git(["worktree", "prune"], repo);
    git([...withoutHooks, "worktree", "add", "-q", "--detach", tree, sha], repo);
    return;
  }
  const lockOfAnEndedGit = inGitFolder(tree, "index.lock");
  rmSync(lockOfAnEndedGit, { force: true });
  const prepareAgainIfItDeletes = (files) => files && rmSync(inGitFolder(tree, PREPARED), { force: true });
  prepareAgainIfItDeletes(git(["diff-tree", "-r", "--name-only", "--diff-filter=D", "HEAD", sha], tree));
  git([...withoutHooks, "checkout", "-q", "--force", "--detach", sha], tree);
  prepareAgainIfItDeletes(git(["clean", "-ffdn"], tree));
  git(["clean", "-ffdq"], tree);
};

const prepareState = (tree) => {
  const { prepare, prepareReads = ["."] } = job.code;
  const files = git(["ls-files", "--stage", "--error-unmatch", "--", ...prepareReads], tree);
  return createHash("sha256").update(JSON.stringify([prepare, job.env, process.version, files])).digest("hex");
};

const prepareWhenNeeded = async (tree, env) => {
  const stamp = inGitFolder(tree, PREPARED);
  const state = prepareState(tree);
  const isPrepared = existsSync(stamp) && readFileSync(stamp, "utf8") === state;
  rmSync(stamp, { force: true });
  if (!isPrepared) {
    const log = join(out, "prepare.log");
    const code = await start("prepare", job.code.prepare, { cwd: tree, env, log: openSync(log, "w") });
    if (code !== 0) throw new Error(`prepare ended with ${code}: ${readFileSync(log, "utf8").slice(-1500)}`);
  }
  return () => writeFileSync(stamp, state);
};

const takeSlot = async (log) => {
  running = spawn(process.execPath, [join(here, "slot.mjs"), "acquire", job.needs], { stdio: ["ignore", "pipe", log], windowsHide: true, detached: !onWindows });
  let number = "";
  running.stdout.setEncoding("utf8").on("data", (text) => { number += text; });
  await once(running, "close");
  running = undefined;
  if (!number) throw new Error(`got no slot of ${job.needs}`);
  return number.trim();
};

const run = async () => {
  mkdirSync(out);
  const started = Date.now();
  const log = openSync(outputFile, "w");
  const env = { ...process.env, ...job.env };
  const watch = watchLease();
  let result;
  try {
    const tree = await takeTree();
    deleteOldRuns();
    checkOut(tree);
    const keepPrepared = job.code.prepare && await prepareWhenNeeded(tree, env);
    const slot = job.needs && await takeSlot(log);
    result = { code: await start("command", job.line, { cwd: tree, env: { ...env, ...(slot && { MULTI_MACHINE_SLOT: slot }) }, log }) };
    if (result.code === 0) keepPrepared?.();
  } catch (error) {
    result = { failed: error.message };
  }
  if (job.needs) spawnSync(process.execPath, [join(here, "slot.mjs"), "release", job.needs], { stdio: "ignore", windowsHide: true });
  clearInterval(watch);
  closeSync(log);
  publish(out, { ...result, minutes: (Date.now() - started) / 60_000 });
};

const runnerDied = (followedSince) => {
  try {
    return !alive(JSON.parse(readFileSync(join(here, "started.json"), "utf8")).pid);
  } catch {
    return Date.now() - followedSince > START_MS;
  }
};

const follow = async (offset) => {
  const say = (frame) => process.stdout.write(`${JSON.stringify(frame)}\n`);
  let lastHeard;
  const hear = () => {
    lastHeard = Date.now();
    utimesSync(heardFile, new Date(), new Date());
  };
  hear();
  process.stdin.on("data", (words) => {
    if (!words.includes("done")) return hear();
    rmSync(here, { recursive: true, maxRetries: 20, retryDelay: 100 });
    process.exit();
  });
  process.stdin.on("end", () => process.exit());
  setInterval(() => {
    say({});
    if (Date.now() - lastHeard > silentMs) process.exit();
  }, heartbeatMs);
  if (!existsSync(out)) await startRunner();
  const chunk = Buffer.alloc(1 << 16);
  const followedSince = Date.now();
  let log;
  for (;;) {
    const died = runnerDied(followedSince);
    const ended = existsSync(resultFile);
    log ??= existsSync(outputFile) ? openSync(outputFile, "r") : undefined;
    for (let size = log === undefined ? 0 : readSync(log, chunk, 0, chunk.length, offset); size; size = readSync(log, chunk, 0, chunk.length, offset)) {
      say({ output: chunk.toString("base64", 0, size) });
      offset += size;
    }
    if (ended) {
      if (log !== undefined) closeSync(log);
      return say({ ended: JSON.parse(readFileSync(resultFile, "utf8")) });
    }
    if (died) return say({ ended: { failed: `the process that ran it on ${job.machine} died` } });
    await sleep(200);
  }
};

const [mode] = process.argv.slice(2);
if (mode === "run") await run();
else if (/^\d+$/.test(mode)) await follow(Number(mode));
else {
  console.error(USAGE);
  process.exitCode = 2;
}
