import { spawn } from "node:child_process";
import { closeSync, openSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { killTree, spawnTree } from "./heavy-gate.mjs";

const GRACE_MS = 2000;

export const runTied =(argv, { cwd, env, logFile, timeoutMinutes, signal }) =>
  new Promise((done) => {
    const log = openSync(logFile, "w");
    // Node on Windows ends an attached child together with its parent, before the keeper can stop the command.
    const keeper = spawn(process.execPath, [fileURLToPath(import.meta.url), ...argv], {
      cwd,
      env,
      stdio: ["pipe", log, log],
      detached: true,
      windowsHide: true,
    });
    closeSync(log);
    keeper.stdin.on("error", () => {});
    const stop = () => keeper.stdin.end();
    signal?.addEventListener("abort", stop);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMinutes * 60 * 1000);
    keeper.on("exit", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      const output = stripVTControlCharacters(readFileSync(logFile, "utf8"));
      done({ outcome: timedOut ? "timed out" : code === 0 ? "passed" : "failed", output });
    });
  });

const keep = (argv) => {
  const child = spawnTree(argv, ["ignore", "inherit", "inherit"], { windowsHide: true });
  child.on("exit", (code) => process.exit(code ?? 1));
  process.stdin.resume().on("close", async () => {
    child.removeAllListeners("exit");
    if (process.platform !== "win32") {
      // heavy-gate.mjs gives its command a process group of its own, which only a signal that it can handle reaches.
      process.kill(-child.pid, "SIGTERM");
      await new Promise((resolve) => setTimeout(resolve, GRACE_MS));
    }
    killTree(child);
    process.exit(1);
  });
};

if (import.meta.main) keep(process.argv.slice(2));
