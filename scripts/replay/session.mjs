import { once } from "node:events";
import { closeSync, copyFileSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { killTree, startTree } from "../../skills/multi-machine/scripts/process-tree.mjs";
import { bash } from "../../skills/multi-machine/scripts/shell.mjs";
import { eventsIn, spentIn } from "./transcript.mjs";

const RESET_MARGIN_MS = Number(process.env.REPLAY_RESET_MARGIN_MS ?? 60_000);
const LONGEST_TIMER_MS = 2 ** 31 - 1;
const GO_ON = "The usage limit has reset. Go on with this work where you stopped, and finish it as the first message says.";
const OF_THE_CALLING_SESSION = /^(?:CLAUDECODE|AI_AGENT|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_CODE_(?:CHILD|SESSION|MESSAGING|AGENT|STARTER|ENTRYPOINT)\w*)$/;

const environment = (env) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !OF_THE_CALLING_SESSION.test(name))), ...env });

const runScript = async ({ program, script, cwd, env, log, mode, timeLimitMs, onStart = () => {} }) => {
  const errors = log.replace(/\.\w+$/, ".err");
  const files = [log, errors].map((file) => openSync(file, mode));
  const started = Date.now();
  const tree = startTree(program, script, { cwd, env: environment(env), stdio: ["ignore", ...files] });
  onStart(tree.pid);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    killTree(tree);
  }, Math.min(timeLimitMs, LONGEST_TIMER_MS));
  const [exit] = await once(tree, "exit").finally(() => clearTimeout(timer));
  files.forEach(closeSync);
  rmSync(`${script}.started`, { force: true });
  return { exit, timedOut, ms: Date.now() - started };
};

export const runShellLine = async ({ folder, name, line, ...rest }) => {
  const [script, log] = [join(folder, `${name}.sh`), join(folder, `${name}.log`)];
  writeFileSync(script, `exec 2>&1\n${line}\n`);
  // Git Bash writes nothing to a file that Node opened for appending.
  const run = await runScript({ ...rest, program: bash, script, log, mode: "w" });
  return { ...run, output: readFileSync(log, "utf8").trimEnd() };
};

const runCommand = async ({ folder, name, log, command, args, cwd, input, ...rest }) => {
  const script = join(folder, `${name}.start.mjs`);
  copyFileSync(join(import.meta.dirname, "start.mjs"), script);
  writeFileSync(`${script}.json`, JSON.stringify({ command, args, cwd, input }));
  try {
    return await runScript({ ...rest, program: process.execPath, script, log, mode: "a" });
  } finally {
    for (const file of [script, `${script}.json`]) rmSync(file, { force: true });
  }
};

const resetOf = ({ is_error: failed, session_id: id, result }) => {
  const [, hour, minute = "0", half] = /hit your 5-hour limit\W+resets (\d+)(?::(\d+))?([ap]m)/.exec(failed && id ? result : "") ?? [];
  if (!hour) return undefined;
  const at = new Date();
  at.setHours((hour % 12) + (half === "pm" ? 12 : 0), Number(minute), 0, 0);
  if (Date.now() - at > 3_600_000) at.setDate(at.getDate() + 1);
  return Math.max(at.getTime(), Date.now()) + RESET_MARGIN_MS;
};

const outcomeOf = ({ last, exit, timedOut }) => {
  if (timedOut) return "timed out";
  if (last?.subtype === "error_max_budget_usd") return "over budget";
  return last && !last.is_error && exit === 0 ? "done" : "failed";
};

export const runSession = async ({ folder, name, args, input, timeLimitMinutes, maxBudgetUsd, ...rest }) => {
  const log = join(folder, `${name}.jsonl`);
  let [usedMs, waitedMs, events, resume] = [0, 0, [], []];
  for (;;) {
    // A resumed session reports the cost of the whole session, but --max-budget-usd counts from the resume.
    const left = maxBudgetUsd - spentIn(events).cost;
    const timeLeftMs = timeLimitMinutes * 60_000 - usedMs;
    if (resume.length && left < 0.01) return finish({ outcome: "over budget" });
    if (resume.length && timeLeftMs <= 0) return finish({ outcome: "timed out" });
    const seen = events.length;
    const run = await runCommand({
      ...rest, folder, name, log, timeLimitMs: timeLeftMs,
      args: [...args, "--max-budget-usd", String(Math.round(left * 100) / 100), "--output-format", "stream-json", "--verbose", ...resume],
      input: resume.length ? GO_ON : input,
    });
    usedMs += run.ms;
    events = eventsIn(log);
    const last = events.slice(seen).findLast(({ type }) => type === "result");
    const until = !run.timedOut && last && resetOf(last);
    if (!until) return finish({ outcome: outcomeOf({ ...run, last }) });
    const waitStart = Date.now();
    await sleep(Math.max(0, until - waitStart));
    waitedMs += Date.now() - waitStart;
    resume = ["--resume", last.session_id];
  }

  function finish({ outcome }) {
    return { outcome, events, usedMs, waitedMs, errors: readFileSync(join(folder, `${name}.err`), "utf8").trim().slice(-1500) };
  }
};
