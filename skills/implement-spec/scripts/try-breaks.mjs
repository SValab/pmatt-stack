import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { killTree, spawnTree } from "./heavy-gate.mjs";

const SQLITE_BUSY = 5;
const DEFAULT_TIMEOUT_MINUTES = 30;
const TAIL_LINES = 20;
const USAGE = `usage: node try-breaks.mjs <breaks.json> [--timeout <minutes>] -- <test command> [args...]
breaks.json: [{ "name", "file", "find", "replace", "expect", "command" (optional) }, ...]`;

const stop = (message, status = 1) => {
  console.error(message);
  process.exit(status);
};
const refuse = (message) => stop(message, 2);
const indent = (text) => text.replace(/^/gm, "  ");
const tail = (output) => indent(output.trimEnd().split("\n").slice(-TAIL_LINES).join("\n"));

const applyBreak = (content, { find, replace }) => {
  const encoding = content[0] === 0xff && content[1] === 0xfe ? "utf16le" : "utf8";
  const newline = content.includes(Buffer.from("\r\n", encoding)) ? "\r\n" : "\n";
  const encode = (text) => Buffer.from(text.replace(/\r?\n/g, newline), encoding);
  const target = encode(find);
  const at = content.indexOf(target);
  if (at === -1) return { error: "the text to find is not in" };
  if (content.indexOf(target, at + 1) !== -1) return { error: "the text to find occurs more than once in" };
  return { broken: Buffer.concat([content.subarray(0, at), encode(replace), content.subarray(at + target.length)]) };
};

const runTests = (argv, timeoutMinutes, logFile) =>
  new Promise((done) => {
    const log = openSync(logFile, "w");
    const child = spawnTree(argv, ["ignore", log, log]);
    closeSync(log);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMinutes * 60 * 1000);
    const finish = (passed) => {
      clearTimeout(timer);
      const output = stripVTControlCharacters(readFileSync(logFile, "utf8"));
      done({ outcome: timedOut ? "timed out" : passed ? "passed" : "failed", output });
    };
    child.on("exit", (code) => finish(code === 0));
  });

const failureLines = (output, expect) => {
  const at = output.indexOf(expect);
  const end = output.indexOf("\n", at + expect.length);
  return output.slice(output.lastIndexOf("\n", at) + 1, end === -1 ? undefined : end).trim();
};

const judge = ({ outcome, output }, unbrokenOutput, expect) => {
  if (outcome === "timed out") return { result: "timed out", detail: tail(output) };
  if (outcome === "passed") return { result: "survived" };
  if (!output.includes(expect)) return { result: "wrong failure", detail: tail(output) };
  if (unbrokenOutput.includes(expect)) {
    return { result: "wrong failure", detail: `  the unbroken run also prints the expected text\n${tail(output)}` };
  }
  return { result: "caught", detail: indent(failureLines(output, expect)) };
};

const readCall = (argv) => {
  const dash = argv.indexOf("--");
  const command = dash === -1 ? [] : argv.slice(dash + 1);
  let call;
  try {
    call = parseArgs({ args: argv.slice(0, dash), options: { timeout: { type: "string" } }, allowPositionals: true });
  } catch {}
  const timeoutMinutes = Number(call?.values.timeout ?? DEFAULT_TIMEOUT_MINUTES);
  if (!command.length || call?.positionals.length !== 1 || !(timeoutMinutes > 0)) refuse(USAGE);
  return { listFile: call.positionals[0], timeoutMinutes, command };
};

const readBreaks = (listFile) => {
  const breaks = JSON.parse(readFileSync(listFile, "utf8"));
  const isComplete = (aBreak) =>
    ["name", "file", "find", "expect"].every((field) => aBreak[field] && typeof aBreak[field] === "string") &&
    typeof aBreak.replace === "string";
  if (!Array.isArray(breaks) || !breaks.length || !breaks.every(isComplete)) refuse(`${listFile} is not a complete break list\n${USAGE}`);
  return breaks;
};

const makeStateFolder = () => {
  const git = spawnSync("git", ["rev-parse", "--git-path", "try-breaks"], { encoding: "utf8" });
  if (git.status !== 0) refuse(git.stderr.trim());
  const folder = resolve(git.stdout.trim());
  mkdirSync(folder, { recursive: true });
  return folder;
};

// SQLite holds its lock through the OS, which drops it when the process dies, so a killed run leaves no stale lock.
const takeLock = (folder) => {
  const lock = new DatabaseSync(join(folder, "lock"));
  try {
    lock.exec("BEGIN EXCLUSIVE");
  } catch (error) {
    if (error.errcode !== SQLITE_BUSY) throw error;
    stop("another run of try-breaks is active in this worktree");
  }
  return lock;
};

const liveBreakIn = (folder) => {
  const liveFile = join(folder, "live.json");
  const originalFile = join(folder, "original");
  const brokenFile = join(folder, "broken");
  return {
    write: ({ name, file, original, broken }) => {
      writeFileSync(originalFile, original);
      writeFileSync(brokenFile, broken);
      writeFileSync(liveFile, JSON.stringify({ name, file: resolve(file) }));
      writeFileSync(file, broken);
    },
    restore: () => {
      if (!existsSync(liveFile)) return undefined;
      const live = JSON.parse(readFileSync(liveFile, "utf8"));
      const original = readFileSync(originalFile);
      const current = readFileSync(live.file);
      if (!current.equals(original)) {
        if (!current.equals(readFileSync(brokenFile))) {
          stop(`${live.file} has changed since the break "${live.name}" went in, so it was left alone.
Take the break out by hand. The original is ${originalFile}. Then delete ${liveFile} and start again.`);
        }
        writeFileSync(live.file, original);
      }
      rmSync(liveFile);
      return live;
    },
  };
};

const main = async (argv) => {
  const { listFile, timeoutMinutes, command } = readCall(argv);
  const folder = makeStateFolder();
  const lock = takeLock(folder);
  const liveBreak = liveBreakIn(folder);
  const left = liveBreak.restore();
  if (left) console.log(`restored ${left.file}, which a killed run left with the break "${left.name}"`);
  const logFile = join(folder, "output.log");

  const breaks = readBreaks(listFile).map((aBreak) => ({ ...aBreak, argv: aBreak.command ? [aBreak.command] : command }));
  const report = (result, name, detail) => console.log([`${result}: ${name}`, detail].filter(Boolean).join("\n"));

  let lastOutput;
  const unbrokenOutputs = new Map();
  for (const { argv } of breaks) {
    const line = argv.join(" ");
    if (unbrokenOutputs.has(line)) continue;
    const { outcome, output } = await runTests(argv, timeoutMinutes, logFile);
    if (outcome !== "passed") {
      report(`the unbroken run ${outcome}, so no break was applied`, line, tail(output));
      process.exitCode = 1;
      return;
    }
    unbrokenOutputs.set(line, output);
    lastOutput = output;
  }

  let caught = 0;
  for (const aBreak of breaks) {
    if (!existsSync(aBreak.file)) {
      report("error", aBreak.name, `  there is no file ${aBreak.file}`);
      continue;
    }
    const original = readFileSync(aBreak.file);
    const { broken, error } = applyBreak(original, aBreak);
    if (error) {
      report("error", aBreak.name, `  ${error} ${aBreak.file}`);
      continue;
    }
    liveBreak.write({ ...aBreak, original, broken });
    const run = await runTests(aBreak.argv, timeoutMinutes, logFile);
    liveBreak.restore();
    const { result, detail } = judge(run, unbrokenOutputs.get(aBreak.argv.join(" ")), aBreak.expect);
    report(result, aBreak.name, detail);
    if (result === "caught") caught += 1;
    lastOutput = run.output;
  }
  if (!caught) console.log(`no break was caught, so this run proves nothing: the tests may not have run\n${tail(lastOutput)}`);
  lock.close();
  process.exitCode = caught === breaks.length ? 0 : 1;
};

await main(process.argv.slice(2));
