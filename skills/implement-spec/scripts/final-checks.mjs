import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { bash } from "../../multi-machine/scripts/shell.mjs";
import { LANES_ONLY, NEEDS_THE_TREE } from "./lanes.mjs";
import { runTied } from "./tied-run.mjs";

const USAGE = `usage: node final-checks.mjs [--timeout <minutes>] '<name>=<command>'...
Runs the commands at the same time, each as a line for Bash, and prints one digest. Give each command its gate command in front: the gate decides how many run at once.
A command that runs try-breaks.mjs waits for the others when its breaks must go into the working tree. Exits 1 when a command fails.`;
const DEFAULT_TIMEOUT_MINUTES = 120;
const LONGEST_FAILURE = 25;
const FAILURE = /^\s*(?:FAIL|✖|×|✗|not ok|survived:|wrong failure:|timed out:|error:|FAILED|.*\berror TS\d+|.*\berror\b.*\d+:\d+|\d+:\d+\s+error)/;

const git = (...args) => spawnSync("git", args, { encoding: "utf8", windowsHide: true }).stdout?.trim() ?? "";

const readCall = (argv) => {
  const at = argv.indexOf("--timeout");
  const timeoutMinutes = at === -1 ? DEFAULT_TIMEOUT_MINUTES : Number(argv[at + 1]);
  const words = at === -1 ? argv : argv.toSpliced(at, 2);
  const checks = words.map((word) => /^([\w-]+)=(.+)$/s.exec(word)).map((match) => match && { name: match[1], command: match[2] });
  const names = new Set(checks.map((check) => check?.name));
  if (!checks.length || checks.includes(null) || names.size < checks.length || !(timeoutMinutes > 0)) {
    console.error(USAGE);
    process.exit(2);
  }
  return { checks, timeoutMinutes };
};

const failureOf = (output) => {
  const lines = output.split(/\r?\n/).filter((line) => line.trim());
  const named = [...new Set(lines.filter((line) => FAILURE.test(line)))];
  const chosen = named.length ? named : lines.slice(-LONGEST_FAILURE);
  const cut = chosen.length - LONGEST_FAILURE;
  return [...chosen.slice(0, LONGEST_FAILURE), ...(cut > 0 ? [`... and ${cut} more`] : [])].map((line) => `  ${line.trim().slice(0, 300)}`).join("\n");
};

const { checks, timeoutMinutes } = readCall(process.argv.slice(2));
const logs = resolve(git("rev-parse", "--git-path", "final-checks"));
mkdirSync(logs, { recursive: true });

const run = async ({ name, command }, env) => {
  const logFile = join(logs, `${name}.log`);
  const script = join(logs, `${name}.sh`);
  writeFileSync(script, `${command}\n`);
  const started = Date.now();
  const { outcome, output, status } = await runTied([bash, script], { logFile, timeoutMinutes, env: { ...process.env, ...env } });
  return { name, outcome, output, status, logFile, seconds: Math.round((Date.now() - started) / 1000) };
};

const state = () => [git("rev-parse", "HEAD"), git("status", "--porcelain"), git("diff", "HEAD")].join("\n");
const before = state();
const first = await Promise.all(checks.map((check) => run(check, { [LANES_ONLY]: "1" })));
const results = [];
for (const [index, result] of first.entries()) results.push(result.status === NEEDS_THE_TREE ? await run(checks[index]) : result);
const isSame = state() === before;

const failed = results.filter(({ outcome }) => outcome !== "passed");
const dirty = git("status", "--porcelain").split("\n").filter(Boolean).length;
console.log(`checks on ${git("rev-parse", "--short=10", "HEAD")}${dirty ? `, with ${dirty} uncommitted files` : ""}`);
for (const { name, outcome, seconds, output, logFile } of results) {
  console.log(`${outcome === "passed" ? "pass" : outcome}: ${name}, ${seconds} s${outcome === "passed" ? "" : `, all output in ${logFile}\n${failureOf(output)}`}`);
}
if (!isSame) console.log("The working tree changed while the checks ran, so they do not count. Run them again.");
process.exitCode = failed.length || !isSame ? 1 : 0;
