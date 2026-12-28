import { spawnSync } from "node:child_process";
import { existsSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const gitBash = "C:/Program Files/Git/bin/bash.exe";
export const bash = existsSync(gitBash) ? gitBash : "bash";

export const attempt = (args, cwd) => {
  const run = spawnSync("git", ["-c", "core.longpaths=true", ...args], { cwd, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 28 });
  return { ok: run.status === 0, text: run.stdout?.trim() ?? "", error: run.stderr?.trim() || run.error?.message };
};

export const git = (args, cwd) => {
  const run = attempt(args, cwd);
  if (!run.ok) throw new Error(`git ${args.join(" ")}: ${run.error}`);
  return run.text;
};

export const publish = (out, result) => {
  writeFileSync(join(out, "result.part"), JSON.stringify(result, null, 1));
  renameSync(join(out, "result.part"), join(out, "result.json"));
};
