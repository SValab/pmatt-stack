import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { spawnTree } from "../../implement-spec/scripts/heavy-gate.mjs";

const STUB_LINES = 30;
const LISTED_FILES = 5;
const USAGE = `usage: node slice.mjs start <commit>
       node slice.mjs red "<behaviour>" --expect "<text of the failure>" -- <test command> [args...]
       node slice.mjs green
       node slice.mjs list`;
const TEST_FILE = /(^|\/)(tests?|__tests__|testing|fixtures)\/|[._-](test|tests|spec|testing|fixtures?)\.[^/]+$|(^|\/)test_[^/]+$/i;
const NOT_CODE = /(^|\/)\.scratch\/|\.(md|json|jsonc|lock|ya?ml|txt|snap|svg|png)$/i;

const stop = (message, status = 1) => {
  console.error(message);
  process.exit(status);
};
const git = (args, env = {}) => {
  const run = spawnSync("git", args, { encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1 << 28, windowsHide: true });
  if (run.status !== 0) stop(run.stderr.trim(), 2);
  return run.stdout.trim();
};
const count = (number) => `${number} line${number === 1 ? "" : "s"}`;

const snapshot = () => {
  const folder = mkdtempSync(join(tmpdir(), "slice-index-"));
  const index = join(folder, "index");
  try {
    const current = resolve(git(["rev-parse", "--git-path", "index"]));
    if (existsSync(current)) copyFileSync(current, index);
    git(["add", "-A", ":/"], { GIT_INDEX_FILE: index });
    return git(["write-tree"], { GIT_INDEX_FILE: index });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};

const changesSince = (tree, now) => {
  const files = git(["-c", "core.quotePath=false", "diff", "--numstat", "--no-renames", tree, now])
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"))
    .map(([added, , file]) => ({ file, added: Number(added) || 0 }));
  const testFiles = files.filter(({ file }) => TEST_FILE.test(file)).map(({ file }) => file);
  const code = files.filter(({ file, added }) => added && !TEST_FILE.test(file) && !NOT_CODE.test(file));
  return { testFiles, code, added: code.reduce((sum, { added }) => sum + added, 0) };
};

const runTests = (command) =>
  new Promise((done) => {
    const child = spawnTree(command, ["ignore", "pipe", "pipe"]);
    let output = "";
    const keep = (chunk) => {
      output += chunk;
      process.stdout.write(chunk);
    };
    child.stdout.setEncoding("utf8").on("data", keep);
    child.stderr.setEncoding("utf8").on("data", keep);
    child.on("close", (code) => done({ passed: code === 0, output: stripVTControlCharacters(output) }));
  });

const logFile = () => resolve(git(["rev-parse", "--git-path", "tdd-slices.json"]));
const save = (log) => writeFileSync(logFile(), JSON.stringify(log, null, 2));
const load = () => {
  const file = logFile();
  if (!existsSync(file)) stop(`Run "node slice.mjs start <commit>" first, with the commit that the work starts from.`, 2);
  return JSON.parse(readFileSync(file, "utf8"));
};
const openSlice = (log) => log.steps.find(({ state }) => state === "red");

const start = ([commit]) => {
  if (!commit) stop(USAGE, 2);
  if (existsSync(logFile()) && load().steps.length) {
    console.log(`already started from ${load().start}, so its slices are kept`);
    return;
  }
  const sha = git(["rev-parse", "--verify", `${commit}^{commit}`]);
  save({ start: sha, green: git(["rev-parse", `${sha}^{tree}`]), steps: [] });
  console.log(`started from ${sha}`);
};

const red = async (args) => {
  const dash = args.indexOf("--");
  const command = dash === -1 ? [] : args.slice(dash + 1);
  let call;
  try {
    call = parseArgs({ args: args.slice(0, dash), options: { expect: { type: "string" } }, allowPositionals: true });
  } catch {}
  const [behaviour] = call?.positionals ?? [];
  const expect = call?.values.expect;
  if (!command.length || call?.positionals.length !== 1 || !expect) stop(USAGE, 2);

  const log = load();
  const open = openSlice(log);
  if (open && open.behaviour !== behaviour) stop(`"${open.behaviour}" is still red. Make it pass and run green before the next slice.`);
  const { code, added } = changesSince(log.green, snapshot());
  if (!open && added > STUB_LINES) {
    stop(`${added} lines of code came before this test, and a stub is at most ${STUB_LINES}:
${code.map(({ file, added }) => `  ${added} ${file}`).join("\n")}
Take out the code that no failing test asked for, and write it again once its test is red.
When the code only tidies what the last slice built, run green first.`);
  }

  const { passed, output } = await runTests(command);
  if (passed) stop(`\nThe test passes before its code, so it proves nothing new. Fix the test, or drop it when another test covers the behaviour.`);
  const failure = output.split("\n").find((line) => line.includes(expect));
  if (!failure) stop(`\nThe test failed for another reason: no line of the output holds "${expect}".`);

  const slice = open ?? { behaviour, state: "red" };
  Object.assign(slice, { command, failure: failure.trim() });
  if (!open) log.steps.push(slice);
  save(log);
  console.log(`\nred: ${behaviour}\nNow write only the code that makes it pass, and run green.`);
};

const green = async () => {
  const log = load();
  const slice = openSlice(log);
  const last = slice ?? log.steps.findLast(({ command }) => command);
  if (!last) stop("There is no slice yet. Write a failing test and run red.", 2);
  const { passed } = await runTests(last.command);
  if (!passed) stop(`\n"${last.behaviour}" still fails.`);
  const now = snapshot();
  const { testFiles, code } = changesSince(log.green, now);
  if (slice) Object.assign(slice, { state: "green", testFiles, code });
  else if (code.length) log.steps.push({ state: "tidy", code });
  save({ ...log, green: now });
  console.log(`\ngreen: ${last.behaviour}`);
};

const codeText = (code) => {
  const sorted = code.toSorted((a, b) => b.added - a.added);
  const texts = sorted.slice(0, LISTED_FILES).map(({ file, added }) => `${count(added)} in ${file}`);
  const rest = sorted.slice(LISTED_FILES);
  if (rest.length) texts.push(`${count(rest.reduce((sum, { added }) => sum + added, 0))} in ${rest.length} more file${rest.length === 1 ? "" : "s"}`);
  return texts.join(", ") || "none";
};
const stepText = ({ state, behaviour, failure, testFiles, code }) => {
  if (state === "tidy") return `- Tidied after green: ${codeText(code)}`;
  const lines = [`- ${behaviour}`, `  - Red: ${failure}`];
  if (state === "red") lines.push("  - still red");
  else lines.push(`  - Test files: ${testFiles.join(", ") || "none"}`, `  - Code: ${codeText(code)}`);
  return lines.join("\n");
};

const list = () => {
  const log = load();
  console.log([`Started from ${log.start}`, ...log.steps.map(stepText)].join("\n"));
  if (!log.steps.length) console.log("No slice is recorded.");
  if (openSlice(log)) process.exitCode = 1;
};

const [name, ...args] = process.argv.slice(2);
const run = { start, red, green, list }[name];
if (!run) stop(USAGE, 2);
await run(args);
