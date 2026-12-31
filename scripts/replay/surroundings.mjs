import { execFile } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { cpus, freemem, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { mentions } from "./paths.mjs";

const run = promisify(execFile);
const GATE = join(tmpdir(), "pmatt-heavy-gate");

const listProcesses = async () => {
  if (process.platform === "win32") {
    const script = "Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, CommandLine | ConvertTo-Json -Compress";
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-Command", script], { maxBuffer: 1 << 26, windowsHide: true });
    return JSON.parse(stdout).map(({ ProcessId, ParentProcessId, CommandLine }) => ({ pid: ProcessId, parent: ParentProcessId, line: CommandLine ?? "" }));
  }
  const { stdout } = await run("ps", ["-A", "-o", "pid=,ppid=,args="], { maxBuffer: 1 << 26 });
  return stdout.trim().split("\n").map((row) => /^\s*(\d+)\s+(\d+)\s*(.*)$/.exec(row)).filter(Boolean).map(([, pid, parent, line]) => ({ pid: Number(pid), parent: Number(parent), line }));
};

const ancestry = (processes, pid) => {
  const byPid = new Map(processes.map((each) => [each.pid, each]));
  const chain = new Set();
  for (let each = byPid.get(pid); each && !chain.has(each); each = byPid.get(each.parent)) chain.add(each);
  return [...chain];
};

const gateRuns = () => {
  try {
    return readdirSync(GATE).filter((file) => file.startsWith("run-"));
  } catch {
    return [];
  }
};

const processorTimes = () =>
  cpus().reduce((sum, { times }) => {
    const total = Object.values(times).reduce((all, time) => all + time, 0);
    return { busy: sum.busy + total - times.idle, total: sum.total + total };
  }, { busy: 0, total: 0 });

const round = (number) => Math.round(number * 100) / 100;
const mean = (numbers) => round(numbers.reduce((sum, number) => sum + number, 0) / numbers.length);

export const watchSurroundings = ({ seconds, checkout, treePid }) => {
  const [loads, memory, foreign, lookups] = [[], [], new Map(), new Map()];
  let before = processorTimes();

  const isOurs = async (pid) => {
    const chain = ancestry(await listProcesses(), pid);
    return chain.some((each) => each.pid === treePid() || mentions(each.line, checkout));
  };
  const lookUp = async (file) => {
    try {
      const { pid, cores, label } = JSON.parse(readFileSync(join(GATE, file), "utf8"));
      if (!(await isOurs(pid))) foreign.set(`${cores} ${label}`, { cores, label });
    } catch {}
  };
  const sample = () => {
    const now = processorTimes();
    if (now.total > before.total) loads.push((now.busy - before.busy) / (now.total - before.total));
    before = now;
    memory.push(freemem() / 2 ** 30);
    for (const file of gateRuns()) if (!lookups.has(file)) lookups.set(file, lookUp(file));
  };

  const timer = setInterval(sample, seconds * 1000);
  return async () => {
    clearInterval(timer);
    sample();
    await Promise.all(lookups.values());
    return {
      samples: loads.length,
      load: loads.length ? { mean: mean(loads), peak: round(Math.max(...loads)) } : undefined,
      freeMemoryGb: { mean: mean(memory), least: round(Math.min(...memory)) },
      otherGateRuns: [...foreign.values()],
    };
  };
};
