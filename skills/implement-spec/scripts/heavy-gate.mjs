import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const POLL_MS = 5000;
const LOCK_RETRY_MS = 25;
const NESTED_GATE_STOP_MS = 2000;
const LOCK_STALE_MS = 30 * 1000;
const RUN_STALE_MS = 6 * 60 * 60 * 1000;
const WAIT_STALE_MS = 12 * POLL_MS;
export const DEFAULT_TIMEOUT_MINUTES = 60;
const DEFAULT_BACKFILL_MINUTES = 10;
const USAGE =
  "usage: node heavy-gate.mjs [--cores N | --exclusive] [--timeout <minutes>] [--name <ignored>] [--slots <ignored>] -- <command> [args...]";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const remove = (file) => {
  try {
    unlinkSync(file);
  } catch {}
};
const tag = () => Math.random().toString(36).slice(2, 8);

export const budget = () => {
  const set = Number(process.env.HEAVY_GATE_CORES);
  return Math.max(1, Number.isInteger(set) && set > 0 ? set : availableParallelism() - 2);
};

const coresToTake = ({ cores, exclusive }, total) =>
  exclusive ? total : Math.min(total, Number.isInteger(cores) && cores > 0 ? cores : Math.ceil(total / 2));

export const gatedRunsAtOnce = (commandLine, total) => {
  const flags = /heavy-gate\.mjs["']?(\s.*?)?\s--\s/.exec(commandLine)?.[1] ?? "";
  if (!commandLine.includes("heavy-gate.mjs")) return undefined;
  const cores = Number(/--cores[\s=](\d+)/.exec(flags)?.[1]);
  return Math.floor(total / coresToTake({ cores, exclusive: flags.includes("--exclusive") }, total));
};

const backfillWindowMs = () => {
  const set = Number(process.env.HEAVY_GATE_BACKFILL_MINUTES);
  return (Number.isFinite(set) && set >= 0 ? set : DEFAULT_BACKFILL_MINUTES) * 60 * 1000;
};

export const locked = async (dir, decide) => {
  const lock = join(dir, "lock");
  let refusedSince;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (error) {
      // Windows answers EPERM instead of EEXIST while it is still deleting the folder.
      refusedSince = error.code === "EPERM" ? (refusedSince ?? Date.now()) : undefined;
      const isBeingDeleted = refusedSince !== undefined && Date.now() - refusedSince < LOCK_STALE_MS;
      if (error.code !== "EEXIST" && !isBeingDeleted) throw error;
      try {
        if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) rmdirSync(lock);
      } catch {}
      await sleep(LOCK_RETRY_MS);
    }
  }
  try {
    return await decide();
  } finally {
    try {
      rmdirSync(lock);
    } catch {}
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

const liveEntries = (dir) =>
  readdirSync(dir).flatMap((file) => {
    if (!/^(run|wait)-/.test(file)) return [];
    let entry;
    try {
      entry = { file, ...JSON.parse(readFileSync(join(dir, file), "utf8")) };
    } catch {
      return [];
    }
    const abandoned = file.startsWith("run-")
      ? Date.now() - entry.started > RUN_STALE_MS
      : Date.now() - statSync(join(dir, file)).mtimeMs > WAIT_STALE_MS;
    if (alive(entry.pid) && !abandoned) return [entry];
    remove(join(dir, file));
    return [];
  });

export const takeSlot = async ({ cores, exclusive = false, label = "" } = {}) => {
  const dir = join(tmpdir(), "pmatt-heavy-gate");
  mkdirSync(dir, { recursive: true });
  const total = budget();
  const want = coresToTake({ cores, exclusive }, total);
  const waitStart = Date.now();
  const waitName = `wait-${waitStart}-${process.pid}-${tag()}`;
  const waitFile = join(dir, waitName);
  const runFile = join(dir, `run-${process.pid}-${waitStart}-${tag()}`);
  const isAhead = ({ file, started }) =>
    file.startsWith("wait-") && (started < waitStart || (started === waitStart && file < waitName));
  let waited = false;
  for (;;) {
    const busy = await locked(dir, () => {
      const live = liveEntries(dir);
      const used = live.filter(({ file }) => file.startsWith("run-")).reduce((sum, run) => sum + run.cores, 0);
      const waitingAhead = live.filter(isAhead);
      const ahead = waitingAhead.length;
      const mayBackfill = waitingAhead.every(({ started }) => Date.now() - started < backfillWindowMs());
      if (used + want > total || !mayBackfill) {
        writeFileSync(waitFile, JSON.stringify({ pid: process.pid, started: waitStart, cores: want, label }));
        return { used, ahead };
      }
      writeFileSync(runFile, JSON.stringify({ pid: process.pid, started: Date.now(), cores: want, label }));
      remove(waitFile);
      return undefined;
    });
    if (!busy) break;
    if (!waited) console.error(`heavy-gate: busy, waiting for ${want} of ${total} cores (${busy.used} in use, ${busy.ahead} runs waiting ahead)`);
    waited = true;
    await sleep(POLL_MS);
  }
  console.error(`heavy-gate: took ${want} of ${total} cores after ${Math.round((Date.now() - waitStart) / 1000)} s`);
  return () => remove(runFile);
};

const quote = (arg) => (/^[\w./:=@,+-]+$/.test(arg) ? arg : `"${arg.replaceAll('"', '\\"')}"`);

export const spawnTree = (argv, stdio, options = {}) => {
  const isShellLine = argv.length === 1;
  // Node spawns a .cmd shim such as pnpm.cmd only through a shell (CVE-2024-27980), and the shell takes one command line.
  const throughShell = process.platform === "win32" || isShellLine;
  const line = isShellLine ? argv[0] : argv.map(quote).join(" ");
  return throughShell
    ? spawn(line, { ...options, stdio, shell: true, detached: process.platform !== "win32" })
    : spawn(argv[0], argv.slice(1), { ...options, stdio, detached: true });
};

export const killTree = (child) => {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  }
};

export const stopTreeWithNestedGates = async (child) => {
  if (process.platform !== "win32") {
    process.kill(-child.pid, "SIGTERM");
    await sleep(NESTED_GATE_STOP_MS);
  }
  killTree(child);
};

export const runGated = async ({ argv, cores, exclusive = false, ungated = false, timeoutMinutes = DEFAULT_TIMEOUT_MINUTES, stdio = "inherit" }) => {
  const release = ungated ? () => {} : await takeSlot({ cores, exclusive, label: argv.join(" ") });
  const child = spawnTree(argv, stdio);
  const interrupt = () => {
    killTree(child);
    release();
    process.exit(130);
  };
  const signals = ["SIGINT", "SIGTERM", "SIGBREAK"];
  for (const signal of signals) process.on(signal, interrupt);
  let timedOut = false;
  const timer = ungated ? undefined : setTimeout(() => {
    timedOut = true;
    console.error(`heavy-gate: killed after ${timeoutMinutes} min, the run's --timeout; find the hang or raise the timeout`);
    killTree(child);
  }, timeoutMinutes * 60 * 1000);
  return new Promise((resolve) => {
    const done = (status) => {
      clearTimeout(timer);
      for (const signal of signals) process.off(signal, interrupt);
      release();
      resolve({ status: timedOut ? 124 : status, timedOut });
    };
    child.on("exit", (code) => done(code ?? 1));
    child.on("error", (error) => {
      console.error(`heavy-gate: ${error.message}`);
      done(1);
    });
  });
};

const main = async (argv) => {
  const dash = argv.indexOf("--");
  const command = dash === -1 ? [] : argv.slice(dash + 1);
  let values;
  try {
    ({ values } = parseArgs({
      args: argv.slice(0, dash === -1 ? argv.length : dash),
      options: {
        cores: { type: "string" },
        exclusive: { type: "boolean" },
        timeout: { type: "string" },
        name: { type: "string" },
        slots: { type: "string" },
      },
    }));
  } catch {}
  const cores = values?.cores === undefined ? undefined : Number(values.cores);
  const timeoutMinutes = values?.timeout === undefined ? DEFAULT_TIMEOUT_MINUTES : Number(values.timeout);
  if (!values || !command.length || (cores !== undefined && !(Number.isInteger(cores) && cores > 0)) || !(timeoutMinutes > 0)) {
    console.error(USAGE);
    process.exit(2);
  }
  const { status } = await runGated({ argv: command, cores, exclusive: values.exclusive, timeoutMinutes });
  process.exit(status);
};

if (import.meta.main) await main(process.argv.slice(2));
