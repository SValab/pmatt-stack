import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { onWindows } from "./process-tree.mjs";

if (onWindows && !readFileSync(0, "utf8")) throw new Error("in-job.ps1 did not put this session in a job object, so nothing could end what it starts");
const { command, args, ...options } = JSON.parse(readFileSync(join(import.meta.dirname, "session.json"), "utf8"));
// PowerShell sets this for its own -ExecutionPolicy Bypass, and each process that it starts inherits it.
delete process.env.PSExecutionPolicyPreference;
const run = spawnSync(command, args, { ...options, stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
if (run.error) console.error(run.error.message);
process.exitCode = run.status ?? 1;
