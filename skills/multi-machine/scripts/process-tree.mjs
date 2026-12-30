import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";

export const onWindows = process.platform === "win32";

export const powershell = (script, ...args) => ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(import.meta.dirname, script), ...args]];

export const startTree = (program, script, { leaveRunning = false, ...options }) => {
  const [command, args] = onWindows
    ? powershell("in-job.ps1", String(process.pid), program, script, ...(leaveRunning ? ["-LeaveRunning"] : []))
    : [program, [script]];
  return spawn(command, args, { ...options, windowsHide: true, detached: !onWindows });
};

const kill = (pid) => {
  try {
    process.kill(pid, "SIGKILL");
  } catch {}
};

export const killTree = ({ pid }) => {
  if (onWindows) return kill(pid);
  const { stdout } = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" });
  const processes = (stdout ?? "").trim().split("\n").map((line) => line.trim().split(/\s+/).map(Number));
  const tree = [pid];
  for (const parent of tree) tree.push(...processes.filter(([, ppid]) => ppid === parent).map(([child]) => child));
  for (const target of [-pid, ...tree]) kill(target);
};
