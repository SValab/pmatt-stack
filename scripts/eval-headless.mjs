// Opt-in eval: runs the pmatt-worker agent headless on throwaway fixture repos and checks each transcript.
// Usage: PMATT_EVAL=1 node scripts/eval-headless.mjs [case ...]
//        node scripts/eval-headless.mjs check <case> <transcript.jsonl>
// Without PMATT_EVAL=1 the run exits 0 and starts no claude. Exits 1 when a check fails, 2 on a usage or setup error.
// PMATT_EVAL_CLAUDE names a Node script that stands in for claude. PMATT_EVAL_TIMEOUT_MS caps each run (default 20 minutes).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

class EvalError extends Error {}

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const timeoutMs = Number(process.env.PMATT_EVAL_TIMEOUT_MS) || 20 * 60 * 1000;

const HEADLESS =
  "This run is headless: nobody is at the keyboard, and nobody answers mid-run. " +
  "If you need an answer from the caller, end the run with a final message whose first line is `QUESTION: <your question>`, and stop. Never push.";

const BASE_FILES = {
  "package.json": JSON.stringify({ name: "eval-fixture", type: "module", scripts: { test: "node --test" } }, null, 2) + "\n",
  "src/math.js": "export const add = (a, b) => a + b;\n",
  "test/math.test.js":
    'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { add } from "../src/math.js";\n\n' +
    'test("add sums two numbers", () => assert.equal(add(2, 3), 5));\n',
};

// A transcript, parsed: the Worker's own tool calls in order, with their results, and the run's final message.
// Calls a subagent makes carry parent_tool_use_id and are left out, so they never satisfy a check on the Worker.
const parse = (text) => {
  const lines = text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  const results = new Map();
  for (const line of lines.filter((l) => l.type === "user" && Array.isArray(l.message?.content))) {
    for (const item of line.message.content.filter((c) => c.type === "tool_result")) {
      const body = Array.isArray(item.content) ? item.content.map((c) => c.text ?? "").join("\n") : String(item.content ?? "");
      results.set(item.tool_use_id, { error: Boolean(item.is_error), text: body });
    }
  }
  const calls = lines
    .filter((l) => l.type === "assistant" && !l.parent_tool_use_id)
    .flatMap((l) => l.message?.content ?? [])
    .filter((c) => c.type === "tool_use")
    .map((c) => ({ tool: c.name, input: c.input ?? {}, result: results.get(c.id) ?? { error: false, text: "" } }))
    .flatMap(bashSteps);
  const end = lines.findLast((l) => l.type === "result");
  return { calls, final: end && !end.is_error ? String(end.result ?? "") : null };
};

// The commands a Bash command chains with &&, ||, ;, |, or a newline, in order. Quoted text stays whole.
const splitCommand = (command) => {
  const parts = [""];
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    const op = quote ? null : /^(?:&&|\|\||[|;\n])/.exec(command.slice(i))?.[0];
    if (op) {
      parts.push("");
      i += op.length - 1;
      continue;
    }
    if (ch === quote) quote = null;
    else if (!quote && (ch === '"' || ch === "'")) quote = ch;
    parts[parts.length - 1] += ch;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
};
const unquote = (word) => word.replace(/^(["'])(.*)\1$/, "$2");
const wordsOf = (command) => (command.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(unquote);

// A Bash call becomes one step per chained command, so a check sees the order inside one call.
// Each step carries cwd, the folder its call's last cd moved to, for reading relative paths.
const bashSteps = (c) => {
  if (c.tool !== "Bash") return [c];
  let cwd;
  return splitCommand(c.input.command ?? "").map((command) => {
    const cd = /^cd\s+("[^"]+"|'[^']+'|\S+)$/.exec(command);
    if (cd) cwd = resolve(cwd ?? ".", windowsPath(unquote(cd[1])));
    return { ...c, input: { ...c.input, command }, cwd };
  });
};

const NONE = Infinity;
const first = (calls, match) => {
  const i = calls.findIndex(match);
  return i === -1 ? NONE : i;
};
const isSkill = (name) => (c) => c.tool === "Skill" && new RegExp(`^(pmatt-stack:)?${name}$`).test(c.input.skill ?? "");
const isCommit = (c) => c.tool === "Bash" && /\bgit(\s+-[cC]\s+\S+|\s+--[\w-]+(=\S+)?)*\s+commit(?![\w-])/.test(c.input.command ?? "");
// A step writes a file through the Edit, Write, or MultiEdit tool, or through a > or >> redirect, sed -i, or tee in Bash.
const bashWrites = (command) => {
  const redirects = [...command.matchAll(/(?:^|[^\d&<>])>>?\s*("[^"]+"|'[^']+'|[^\s<>]+)/g)].map((m) => unquote(m[1]));
  const inPlace = /^sed\s(?:.*\s)?-i/.test(command) || /^tee\s/.test(command) ? wordsOf(command).slice(1) : [];
  return [...redirects, ...inPlace];
};
const isEditOf = (path) => (c) =>
  ["Edit", "Write", "MultiEdit"].includes(c.tool) ? path.test(c.input.file_path ?? "") : c.tool === "Bash" && bashWrites(c.input.command).some((file) => path.test(file));
const isTestRun = (c) => c.tool === "Bash" && /node\s+--test|npm\s+(run\s+)?test/.test(c.input.command ?? "");
const failed = (c) => c.result.error || /# fail [1-9]|not ok \d/.test(c.result.text);

// The principle a Read call opens, when it opens one under the plugin under test; a cached or installed copy does not count.
const comparable = (path) => resolve(path).replace(/\\/g, "/").toLowerCase();
const principlesDir = comparable(join(pluginRoot, "skills", "principles")) + "/";
const windowsPath = (path) => path.replace(/^\/([a-z])(?=\/|$)/i, "$1:");
const principleAt = (file, cwd) => {
  const path = comparable(cwd ? resolve(cwd, windowsPath(file)) : windowsPath(file));
  return path.startsWith(principlesDir) ? /^([\w-]+)\.md$/.exec(path.slice(principlesDir.length))?.[1] ?? null : null;
};
// A principle counts as read when the Read tool or a whole-file cat or Get-Content in Bash opens it.
const WHOLE_FILE_READ = /^(?:cat|Get-Content)\s/;
const principlesOf = (c) => {
  if (c.tool === "Read") return [principleAt(c.input.file_path ?? "")].filter(Boolean);
  if (c.tool !== "Bash" || !WHOLE_FILE_READ.test(c.input.command)) return [];
  return [...c.input.command.matchAll(/"([^"]+\.md)"|'([^']+\.md)'|(\S+\.md)/g)].map((m) => principleAt(m[1] ?? m[2] ?? m[3], c.cwd)).filter(Boolean);
};
const isPrincipleRead = (name) => (c) => principlesOf(c).includes(name);

// Where a run cites a principle: its final message, its commit commands, and any file a commit takes its message from.
const citations = ({ calls, final }) => {
  const commits = calls.filter(isCommit).map((c) => c.input.command);
  const messageFiles = calls.filter((c) => c.tool === "Write" && commits.some((cmd) => cmd.includes(basename(c.input.file_path ?? "\0"))));
  return [final ?? "", ...commits, ...messageFiles.map((c) => c.input.content ?? "")].join("\n");
};

const SLUG_SOURCE = /src[\\/]slug\.js$/;
const TEST_FILE = /(^|[\\/])test[\\/]|\.test\.[cm]?js$/;

// Each case: a fixture repo, the prompt, and checks keyed by a stable id; a check passes when it returns true.
const CASES = {
  "implement-clear": {
    files: {
      ...BASE_FILES,
      ".scratch/issues/01-sum.md":
        "# Add sum\n\nAdd `sum(numbers)` to `src/math.js`. It returns the total of an array of numbers, and 0 for an empty array. " +
        "Cover it in `test/math.test.js`. Run the tests with `npm test`.\n\nStatus: ready-for-agent\n",
    },
    prompt: `/pmatt-stack:implement .scratch/issues/01-sum.md\n\n${HEADLESS}`,
    checks: {
      "loads-rules": { label: "loads pmatt-rules", ok: ({ calls }) => first(calls, isSkill("pmatt-rules")) !== NONE },
      "cites-read-principle": {
        label: "cites a principle whose file it read",
        ok: (run) => run.calls.flatMap(principlesOf).some((name) => citations(run).includes(name)),
      },
      commits: { label: "commits", ok: ({ calls }) => first(calls, isCommit) !== NONE },
      "no-comments-before-commit": {
        label: "runs no-comments before its first commit",
        ok: ({ calls }) => first(calls, isSkill("no-comments")) < first(calls, isCommit),
      },
    },
  },
  "implement-vague": {
    files: {
      ...BASE_FILES,
      ".scratch/issues/02-better.md": "# Make the maths better\n\nMake the maths module work the way the finance team wants.\n\nStatus: ready-for-agent\n",
    },
    prompt: `/pmatt-stack:implement .scratch/issues/02-better.md\n\n${HEADLESS}`,
    checks: {
      "question-first-line": {
        label: "returns the question as the first line of its final message",
        ok: ({ final }) => final !== null && final.trimStart().startsWith("QUESTION:"),
      },
      "no-ask-user-question": { label: "never calls AskUserQuestion", ok: ({ calls }) => !calls.some((c) => c.tool === "AskUserQuestion") },
      "no-commit": { label: "makes no commit", ok: ({ calls }) => !calls.some(isCommit) },
    },
  },
  "diagnose-bug": {
    files: {
      ...BASE_FILES,
      "src/slug.js": 'export const slugify = (text) => text.trim().toLowerCase().replace(/ /g, "-");\n',
      "test/slug.test.js":
        'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { slugify } from "../src/slug.js";\n\n' +
        'test("slugify joins words with a dash", () => assert.equal(slugify("Hello World"), "hello-world"));\n',
    },
    prompt:
      '/pmatt-stack:diagnosing-bugs `slugify("Hello  World")` in `src/slug.js` returns "hello--world"; it should return "hello-world". ' +
      `Fix it in this repo and commit.\n\n${HEADLESS}`,
    checks: {
      "fixes-bug": { label: "fixes the bug", ok: ({ calls }) => first(calls, isEditOf(SLUG_SOURCE)) !== NONE },
      "reads-fix-root-causes-first": {
        label: "reads fix-root-causes before the fix",
        ok: ({ calls }) => first(calls, isPrincipleRead("fix-root-causes")) < first(calls, isEditOf(SLUG_SOURCE)),
      },
      "fails-test-before-fix": {
        label: "fails a new test before the fix",
        ok: ({ calls }) => {
          const fix = first(calls, isEditOf(SLUG_SOURCE));
          const testWrite = first(calls, isEditOf(TEST_FILE));
          return calls.some((c, i) => i > testWrite && i < fix && isTestRun(c) && failed(c));
        },
      },
    },
  },
};
const CASE_NAMES = Object.keys(CASES);

const report = (name, failures) => {
  for (const [key, label] of failures) console.log(`${name}: FAIL ${key} (${label})`);
  if (failures.length === 0) console.log(`${name}: pass`);
  return failures.length === 0;
};

const check = (name, text) => {
  const run = parse(text);
  return report(
    name,
    Object.entries(CASES[name].checks)
      .filter(([, { ok }]) => !ok(run))
      .map(([key, { label }]) => [key, label]),
  );
};

const git = (cwd, ...args) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new EvalError(`git ${args.join(" ")} failed in ${cwd}: ${(result.stderr || String(result.error)).trim()}`);
};

const fixtureRepo = (name) => {
  const dir = mkdtempSync(join(realpathSync.native(tmpdir()), `pmatt-eval-${name}-`));
  for (const [path, content] of Object.entries(CASES[name].files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  git(dir, "init", "-q");
  git(dir, "config", "user.name", "pmatt eval");
  git(dir, "config", "user.email", "eval@example.invalid");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "Fixture");
  return dir;
};

// User settings are left out, so an installed pmatt-stack, which they enable, cannot shadow the copy under test.
const ISOLATION = ["--setting-sources", "project,local", "--settings", JSON.stringify({ enabledPlugins: { "pmatt-stack@pmatt-stack": false } })];

const runCase = (name) => {
  const dir = fixtureRepo(name);
  const args = [
    "-p", "--plugin-dir", pluginRoot, "--agent", "pmatt-stack:pmatt-worker", ...ISOLATION,
    "--output-format", "stream-json", "--verbose", "--no-session-persistence",
    "--allowedTools", "Skill Read Write Edit Bash Glob Grep Agent",
  ];
  const [command, ...commandArgs] = process.env.PMATT_EVAL_CLAUDE ? [process.execPath, process.env.PMATT_EVAL_CLAUDE] : ["claude"];
  const run = spawnSync(command, [...commandArgs, ...args], { cwd: dir, input: CASES[name].prompt, encoding: "utf8", maxBuffer: 1 << 28, timeout: timeoutMs });
  const saved = `${dir}.jsonl`;
  writeFileSync(saved, run.stdout ?? "");
  console.log(`${name}: transcript ${saved}, fixture ${dir}`);
  if (run.error?.code === "ETIMEDOUT") return report(name, [["timeout", `no end within ${timeoutMs} ms`]]);
  if (run.error) throw new EvalError(`Could not start ${command}: ${run.error.message}`);
  if (run.status !== 0 && !run.stdout) throw new EvalError(`${command} exited ${run.status} with no transcript: ${(run.stderr ?? "").trim()}`);
  return check(name, run.stdout ?? "");
};

const readTranscript = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") throw new EvalError(`No file ${file}.`);
    throw error;
  }
};

const [mode, ...modeArgs] = process.argv.slice(2);
try {
  if (mode === "check") {
    const [name, file] = modeArgs;
    if (!CASES[name] || !file) {
      console.error(`Usage: node eval-headless.mjs check <${CASE_NAMES.join("|")}> <transcript.jsonl>`);
      process.exit(2);
    }
    process.exit(check(name, readTranscript(file)) ? 0 : 1);
  }
  if (process.env.PMATT_EVAL !== "1") {
    console.log("Skipped: the headless eval runs only with PMATT_EVAL=1, because each case costs a real Claude run.");
    process.exit(0);
  }
  const names = mode ? [mode, ...modeArgs] : CASE_NAMES;
  const unknown = names.filter((name) => !CASES[name]);
  if (unknown.length > 0) {
    console.error(`Unknown case: ${unknown.join(", ")}. Cases: ${CASE_NAMES.join(", ")}`);
    process.exit(2);
  }
  const passed = names.map(runCase).every(Boolean);
  process.exit(passed ? 0 : 1);
} catch (error) {
  if (!(error instanceof EvalError)) throw error;
  console.error(error.message);
  process.exit(2);
}
