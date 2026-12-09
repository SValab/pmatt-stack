import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const POLL_MS = 5000;
const STALE_MS = 4 * 60 * 60 * 1000;
const USAGE = "usage: node heavy-gate.mjs [--name <name>] [--slots N] -- <command> [args...]";

const gateDir = (name) => join(tmpdir(), `${name.replace(/[^\w.-]/g, "-")}-gate`);

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
};

const takeBackIfAbandoned = (file) => {
  let holder;
  try {
    holder = readFileSync(file, "utf8").split(" ", 2).map(Number);
  } catch {
    return;
  }
  const [pid, started] = holder;
  if (alive(pid) && Date.now() - started <= STALE_MS) return;
  try {
    unlinkSync(file);
  } catch {}
};

const tryTake = (dir, slots, label) => {
  for (let i = 0; i < slots; i++) {
    const file = join(dir, `slot-${i}`);
    takeBackIfAbandoned(file);
    try {
      const fd = openSync(file, "wx");
      writeSync(fd, `${process.pid} ${Date.now()} ${label}`);
      closeSync(fd);
      return file;
    } catch {}
  }
  return undefined;
};

export const takeSlot = async ({ name, slots, label }) => {
  const dir = gateDir(name);
  mkdirSync(dir, { recursive: true });
  const waitStart = Date.now();
  let slot = tryTake(dir, slots, label);
  if (!slot) console.error(`heavy-gate: all ${slots} slots in ${dir} busy, waiting`);
  while (!slot) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    slot = tryTake(dir, slots, label);
  }
  console.error(`heavy-gate: took ${slot} after ${Math.round((Date.now() - waitStart) / 1000)} s`);
  return () => {
    try {
      unlinkSync(slot);
    } catch {}
  };
};

const quote = (arg) => (/^[\w./:=@,+-]+$/.test(arg) ? arg : `"${arg.replaceAll('"', '\\"')}"`);

const main = async (argv) => {
  const dash = argv.indexOf("--");
  const [command, ...args] = dash === -1 ? [] : argv.slice(dash + 1);
  let values;
  try {
    ({ values } = parseArgs({
      args: argv.slice(0, dash === -1 ? argv.length : dash),
      options: { name: { type: "string", default: "heavy" }, slots: { type: "string", default: "2" } },
    }));
  } catch {}
  const slots = Number(values?.slots);
  if (!command || !Number.isInteger(slots) || slots < 1) {
    console.error(USAGE);
    process.exit(2);
  }
  const release = await takeSlot({ name: values.name, slots, label: [command, ...args].join(" ") });
  // Node spawns a .cmd shim such as pnpm.cmd only through a shell (CVE-2024-27980), and the shell takes one command line.
  const child =
    process.platform === "win32"
      ? spawn([command, ...args].map(quote).join(" "), { stdio: "inherit", shell: true })
      : spawn(command, args, { stdio: "inherit" });
  for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(signal, () => child.kill());
  child.on("exit", (code) => {
    release();
    process.exit(code ?? 1);
  });
  child.on("error", (error) => {
    release();
    console.error(`heavy-gate: ${error.message}`);
    process.exit(1);
  });
};

if (import.meta.main) await main(process.argv.slice(2));
