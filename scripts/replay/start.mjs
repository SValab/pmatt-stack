import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { command, args, cwd, input } = JSON.parse(readFileSync(`${import.meta.filename}.json`, "utf8"));
// PowerShell sets this for its own -ExecutionPolicy Bypass, and each process that it starts inherits it.
delete process.env.PSExecutionPolicyPreference;
const run = spawnSync(command, args, { cwd, input, stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
if (run.error) console.error(run.error.message);
process.exitCode = run.status ?? 1;
