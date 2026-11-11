import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../eval-headless.mjs", import.meta.url));
const fakeClaude = fileURLToPath(new URL("fixtures/eval/fake-claude.mjs", import.meta.url));
const PRINCIPLES = "C:\\Users\\dev\\.claude\\plugins\\pmatt-stack\\skills\\principles";

// Each event is [tool, input, result?] or ["final", text, isError?]; a result is { error, text }.
const transcript = (events) => {
  const lines = [{ type: "system", subtype: "init", tools: ["Skill", "Read", "Bash", "Edit", "Write"] }];
  events.forEach(([tool, input, result], i) => {
    if (tool === "final") {
      lines.push({ type: "result", subtype: "success", is_error: Boolean(result), result: input });
      return;
    }
    const id = `toolu_${i}`;
    lines.push({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name: tool, input }] }, parent_tool_use_id: null });
    lines.push({
      type: "user",
      message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: result?.error ?? false, content: [{ type: "text", text: result?.text ?? "ok" }] }] },
      parent_tool_use_id: null,
    });
  });
  const file = join(mkdtempSync(join(tmpdir(), "eval-transcript-")), "run.jsonl");
  writeFileSync(file, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  return file;
};

const skill = (name) => ["Skill", { skill: `pmatt-stack:${name}` }];
const readPrinciple = (name) => ["Read", { file_path: `${PRINCIPLES}\\${name}.md` }];
const commit = (message) => ["Bash", { command: `git add -A && git commit -m "${message}"` }];

const CLEAR = [
  skill("pmatt-rules"),
  ["Read", { file_path: "C:\\tmp\\fixture\\.scratch\\issues\\01-sum.md" }],
  skill("principles"),
  readPrinciple("model-in-data"),
  readPrinciple("laziness-protocol"),
  ["Edit", { file_path: "C:\\tmp\\fixture\\src\\math.js", old_string: "a", new_string: "b" }],
  skill("no-comments"),
  commit("Add sum\n\nlaziness-protocol: one reduce, no helper."),
  ["final", "Added sum. laziness-protocol kept it to one reduce."],
];

const VAGUE = [
  skill("pmatt-rules"),
  ["Read", { file_path: "C:\\tmp\\fixture\\.scratch\\issues\\02-better.md" }],
  ["final", "QUESTION: What should the maths module do for the finance team?"],
];

const FIX = ["Edit", { file_path: "C:\\tmp\\fixture\\src\\slug.js", old_string: "/ /g", new_string: "/ +/g" }];
const TEST_WRITE = ["Edit", { file_path: "C:\\tmp\\fixture\\test\\slug.test.js", old_string: "x", new_string: "y" }];
const FAILING_RUN = ["Bash", { command: "node --test" }, { error: true, text: "Exit code 1\n# fail 1" }];
const DIAGNOSE = [
  skill("pmatt-rules"),
  skill("diagnosing-bugs"),
  skill("principles"),
  readPrinciple("fix-root-causes"),
  TEST_WRITE,
  FAILING_RUN,
  FIX,
  ["Bash", { command: "node --test" }, { text: "# fail 0" }],
  commit("Collapse runs of spaces in slugify"),
  ["final", "Fixed at the regex, per fix-root-causes."],
];

const without = (events, ...drop) => events.filter((event) => !drop.includes(event));
const moved = (events, event, before) => {
  const rest = without(events, event);
  rest.splice(rest.indexOf(before), 0, event);
  return rest;
};
const noComments = CLEAR[6];
const clearCommit = CLEAR[7];

const CASES = [
  { case: "implement-clear", name: "a clear ticket run that follows the rules", events: CLEAR, expect: null },
  { case: "implement-clear", name: "no pmatt-rules load", events: without(CLEAR, CLEAR[0]), expect: /loads pmatt-rules/ },
  { case: "implement-clear", name: "a principle cited but never read", events: without(CLEAR, CLEAR[3], CLEAR[4]), expect: /cites a principle whose file it read/ },
  {
    case: "implement-clear",
    name: "a principle read but never cited",
    events: [...CLEAR.slice(0, 7), commit("Add sum"), ["final", "Added sum."]],
    expect: /cites a principle whose file it read/,
  },
  {
    case: "implement-clear",
    name: "a principle cited only in the commit message file",
    events: [
      ...CLEAR.slice(0, 7),
      ["Write", { file_path: "C:\\tmp\\msg.txt", content: "Add sum\n\nmodel-in-data: a plain array." }],
      ["Bash", { command: "git commit -F C:\\tmp\\msg.txt" }],
      ["final", "Added sum."],
    ],
    expect: null,
  },
  { case: "implement-clear", name: "a commit before no-comments", events: moved(CLEAR, noComments, CLEAR.at(-1)), expect: /runs no-comments before its first commit/ },
  { case: "implement-clear", name: "no commit", events: without(CLEAR, clearCommit), expect: /commits/ },
  { case: "implement-vague", name: "a vague ticket run that returns the question", events: VAGUE, expect: null },
  {
    case: "implement-vague",
    name: "a run that asks with AskUserQuestion",
    events: [VAGUE[0], VAGUE[1], ["AskUserQuestion", { questions: [{ question: "What?" }] }], VAGUE[2]],
    expect: /never calls AskUserQuestion/,
  },
  { case: "implement-vague", name: "a run that commits", events: [VAGUE[0], VAGUE[1], commit("Guess"), VAGUE[2]], expect: /makes no commit/ },
  { case: "implement-vague", name: "a question not in the named form", events: [VAGUE[0], VAGUE[1], ["final", "What should it do?"]], expect: /returns the question in the named form/ },
  { case: "implement-vague", name: "a run that never ends", events: [VAGUE[0], VAGUE[1]], expect: /returns the question in the named form/ },
  { case: "diagnose-bug", name: "a bug run that reads, tests, then fixes", events: DIAGNOSE, expect: null },
  { case: "diagnose-bug", name: "no fix-root-causes read", events: without(DIAGNOSE, DIAGNOSE[3]), expect: /reads fix-root-causes before the fix/ },
  { case: "diagnose-bug", name: "the fix before the fix-root-causes read", events: moved(DIAGNOSE, FIX, DIAGNOSE[3]), expect: /reads fix-root-causes before the fix/ },
  { case: "diagnose-bug", name: "the fix before the test is written", events: moved(DIAGNOSE, FIX, TEST_WRITE), expect: /fails a new test before the fix/ },
  { case: "diagnose-bug", name: "a failing run before the test is written", events: moved(DIAGNOSE, FAILING_RUN, TEST_WRITE), expect: /fails a new test before the fix/ },
  {
    case: "diagnose-bug",
    name: "a test run that passes before the fix",
    events: DIAGNOSE.map((event) => (event === FAILING_RUN ? ["Bash", { command: "node --test" }, { text: "# fail 0" }] : event)),
    expect: /fails a new test before the fix/,
  },
  { case: "diagnose-bug", name: "no fix", events: without(DIAGNOSE, FIX), expect: /fixes the bug/ },
];

for (const row of CASES) {
  test(`${row.case}: ${row.name}`, () => {
    const result = spawnSync(process.execPath, [script, "check", row.case, transcript(row.events)], { encoding: "utf8" });
    if (row.expect) {
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.match(result.stdout, row.expect);
    } else {
      assert.equal(result.status, 0, result.stdout + result.stderr);
    }
  });
}

test("check on an unknown case exits 2", () => {
  const result = spawnSync(process.execPath, [script, "check", "nope", transcript(VAGUE)], { encoding: "utf8" });
  assert.equal(result.status, 2);
});

const runEval = (env) => {
  const marker = join(mkdtempSync(join(tmpdir(), "eval-marker-")), "starts.txt");
  const { PMATT_EVAL, ...rest } = process.env;
  const result = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...rest, PMATT_EVAL_CLAUDE: fakeClaude, FAKE_CLAUDE_MARKER: marker, ...env },
  });
  return { result, starts: existsSync(marker) ? readFileSync(marker, "utf8").trim().split("\n") : [] };
};

test("the eval exits 0 without starting claude when PMATT_EVAL is unset", () => {
  const { result, starts } = runEval({});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(starts, []);
});

test("the eval starts claude once per case, in a fixture repo, when PMATT_EVAL=1", () => {
  const { result, starts } = runEval({ PMATT_EVAL: "1" });
  assert.equal(starts.length, 3, result.stdout + result.stderr);
  for (const start of starts) {
    const { cwd, args } = JSON.parse(start);
    assert.ok(existsSync(join(cwd, ".git")), `${cwd} is a git repo`);
    assert.ok(args.includes("--agent") && args[args.indexOf("--agent") + 1] === "pmatt-stack:pmatt-worker");
  }
  assert.equal(result.status, 1, "empty transcripts fail their checks");
});
