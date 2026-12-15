import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../eval-headless.mjs", import.meta.url));
const pluginRoot = fileURLToPath(new URL("../..", import.meta.url));
const fakeClaude = fileURLToPath(new URL("fixtures/eval/fake-claude.mjs", import.meta.url));
const PRINCIPLES = join(pluginRoot, "skills", "principles");
const CACHED_PRINCIPLES = "C:\\Users\\dev\\.claude\\plugins\\cache\\pmatt-stack\\skills\\principles";

const scratch = mkdtempSync(join(tmpdir(), "eval-headless-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 5 }));
const scratchDir = (prefix) => mkdtempSync(join(scratch, prefix));

// A tool call by the Worker, or by a subagent when parent names the Agent call that started it.
const call = (tool, input, { result = { error: false, text: "ok" }, parent = null } = {}) => ({ tool, input, result, parent });
const final = (text, { error = false } = {}) => ({ final: text, error });

const transcript = (events) => {
  const lines = [{ type: "system", subtype: "init", tools: ["Skill", "Read", "Bash", "Edit", "Write"] }];
  events.forEach((event, i) => {
    if ("final" in event) {
      lines.push({ type: "result", subtype: "success", is_error: event.error, result: event.final });
      return;
    }
    const id = `toolu_${i}`;
    const parent_tool_use_id = event.parent;
    lines.push({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name: event.tool, input: event.input }] }, parent_tool_use_id });
    lines.push({
      type: "user",
      message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: event.result.error, content: [{ type: "text", text: event.result.text }] }] },
      parent_tool_use_id,
    });
  });
  const file = join(scratchDir("transcript-"), "run.jsonl");
  writeFileSync(file, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  return file;
};

const skill = (name, options) => call("Skill", { skill: `pmatt-stack:${name}` }, options);
const readPrinciple = (name, { from = PRINCIPLES, ...options } = {}) => call("Read", { file_path: join(from, `${name}.md`) }, options);
const catPrinciples = (paths) => call("Bash", { command: `cat ${paths}` });
const gitBashPath = (path) => path.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`);
const commit = (message) => call("Bash", { command: `git add -A && git commit -m "${message}"` });

const loadRules = skill("pmatt-rules");
const readModelInData = readPrinciple("model-in-data");
const readLaziness = readPrinciple("laziness-protocol");
const noComments = skill("no-comments");
const clearCommit = commit("Add sum\n\nlaziness-protocol: one reduce, no helper.");
const clearFinal = final("Added sum. laziness-protocol kept it to one reduce.");
const CLEAR = [
  loadRules,
  call("Read", { file_path: "C:\\tmp\\fixture\\.scratch\\issues\\01-sum.md" }),
  skill("principles"),
  readModelInData,
  readLaziness,
  call("Edit", { file_path: "C:\\tmp\\fixture\\src\\math.js", old_string: "a", new_string: "b" }),
  noComments,
  clearCommit,
  clearFinal,
];
const CLEAR_BEFORE_COMMIT = CLEAR.slice(0, CLEAR.indexOf(clearCommit));

const readVagueTicket = call("Read", { file_path: "C:\\tmp\\fixture\\.scratch\\issues\\02-better.md" });
const question = final("QUESTION: What should the maths module do for the finance team?");
const VAGUE = [loadRules, readVagueTicket, question];

const readFixRootCauses = readPrinciple("fix-root-causes");
const fix = call("Edit", { file_path: "C:\\tmp\\fixture\\src\\slug.js", old_string: "/ /g", new_string: "/ +/g" });
const testWrite = call("Edit", { file_path: "C:\\tmp\\fixture\\test\\slug.test.js", old_string: "x", new_string: "y" });
const failingRun = call("Bash", { command: "node --test" }, { result: { error: true, text: "Exit code 1\n# fail 1" } });
const DIAGNOSE = [
  loadRules,
  skill("diagnosing-bugs"),
  skill("principles"),
  readFixRootCauses,
  testWrite,
  failingRun,
  fix,
  call("Bash", { command: "node --test" }, { result: { error: false, text: "# fail 0" } }),
  commit("Collapse runs of spaces in slugify"),
  final("Fixed at the regex, per fix-root-causes."),
];

const appendTest = `printf '%s\\n' 'test("collapses runs", () => assert.equal(slugify("a  b"), "a-b"));' >> test/slug.test.js`;
const bashTestWriteThenRun = `cd "C:/tmp/fixture" && ${appendTest} && npm test 2>&1 | tail -30`;
const bashTestRunThenWrite = `cd "C:/tmp/fixture" && npm test 2>&1 | tail -30; ${appendTest}`;
const sedFix = call("Bash", { command: `cd "C:/tmp/fixture" && sed -i 's#/ /g#/ +/g#' src/slug.js && cat src/slug.js` });

const without = (events, ...drop) => events.filter((event) => !drop.includes(event));
const replaced = (events, old, event) => events.map((each) => (each === old ? event : each));
const moved = (events, event, before) => {
  const others = without(events, event);
  others.splice(others.indexOf(before), 0, event);
  return others;
};
const SUBAGENT = "toolu_agent";
const startSubagent = call("Agent", { description: "helper", prompt: "help" });

const ROWS = [
  { case: "implement-clear", name: "a clear ticket run that follows the rules", events: CLEAR, fails: [] },
  { case: "implement-clear", name: "no pmatt-rules load", events: without(CLEAR, loadRules), fails: ["loads-rules"] },
  { case: "implement-clear", name: "a principle cited but never read", events: without(CLEAR, readModelInData, readLaziness), fails: ["cites-read-principle"] },
  {
    case: "implement-clear",
    name: "a principle read but never cited",
    events: [...CLEAR_BEFORE_COMMIT, commit("Add sum"), final("Added sum.")],
    fails: ["cites-read-principle"],
  },
  {
    case: "implement-clear",
    name: "a principle cited only in the commit message file",
    events: [
      ...CLEAR_BEFORE_COMMIT,
      call("Write", { file_path: "C:\\tmp\\msg.txt", content: "Add sum\n\nmodel-in-data: a plain array." }),
      call("Bash", { command: "git commit -F C:\\tmp\\msg.txt" }),
      final("Added sum."),
    ],
    fails: [],
  },
  {
    case: "implement-clear",
    name: "a cited principle read from a cached copy of the plugin",
    events: replaced(without(CLEAR, readModelInData), readLaziness, readPrinciple("laziness-protocol", { from: CACHED_PRINCIPLES })),
    fails: ["cites-read-principle"],
  },
  {
    case: "implement-clear",
    name: "a cited principle read only by a subagent",
    events: replaced(without(CLEAR, readModelInData), readLaziness, readPrinciple("laziness-protocol", { parent: SUBAGENT })),
    fails: ["cites-read-principle"],
  },
  {
    case: "implement-clear",
    name: "a cited principle read in full with cat in Bash",
    events: replaced(without(CLEAR, readModelInData), readLaziness, catPrinciples(`"${join(PRINCIPLES, "model-in-data.md")}" "${join(PRINCIPLES, "laziness-protocol.md")}"`)),
    fails: [],
  },
  {
    case: "implement-clear",
    name: "a cited principle read in full with cat through a Git Bash path",
    events: replaced(without(CLEAR, readModelInData), readLaziness, catPrinciples(gitBashPath(join(PRINCIPLES, "laziness-protocol.md")))),
    fails: [],
  },
  {
    case: "implement-clear",
    name: "a cited principle read with cat after a cd into the principles folder",
    events: replaced(without(CLEAR, readModelInData), readLaziness, call("Bash", { command: `cd "${gitBashPath(PRINCIPLES)}" && cat model-in-data.md laziness-protocol.md` })),
    fails: [],
  },
  {
    case: "implement-clear",
    name: "a cited principle read with cat after a cd into a cached copy of the plugin",
    events: replaced(without(CLEAR, readModelInData), readLaziness, call("Bash", { command: `cd "${CACHED_PRINCIPLES}" && cat laziness-protocol.md` })),
    fails: ["cites-read-principle"],
  },
  {
    case: "implement-clear",
    name: "a cited principle read only in part with head",
    events: replaced(without(CLEAR, readModelInData), readLaziness, call("Bash", { command: `head -5 "${join(PRINCIPLES, "laziness-protocol.md")}"` })),
    fails: ["cites-read-principle"],
  },
  {
    case: "implement-clear",
    name: "a cited principle read with cat from a cached copy of the plugin",
    events: replaced(without(CLEAR, readModelInData), readLaziness, catPrinciples(`"${join(CACHED_PRINCIPLES, "laziness-protocol.md")}"`)),
    fails: ["cites-read-principle"],
  },
  { case: "implement-clear", name: "a commit before no-comments", events: moved(CLEAR, noComments, clearFinal), fails: ["no-comments-before-commit"] },
  {
    case: "implement-clear",
    name: "no-comments run only by a subagent",
    events: replaced(CLEAR, noComments, skill("no-comments", { parent: SUBAGENT })),
    fails: ["no-comments-before-commit"],
  },
  { case: "implement-clear", name: "no commit", events: without(CLEAR, clearCommit), fails: ["commits"] },
  {
    case: "implement-clear",
    name: "git commit-tree and git log are not commits",
    events: replaced(CLEAR, clearCommit, call("Bash", { command: "git commit-tree HEAD^{tree} && git log --grep commit" })),
    fails: ["commits"],
  },
  {
    case: "implement-clear",
    name: "git -C <dir> commit is a commit",
    events: replaced(CLEAR, clearCommit, call("Bash", { command: 'git -C C:\\tmp\\fixture commit -m "laziness-protocol"' })),
    fails: [],
  },
  { case: "implement-vague", name: "a vague ticket run that returns the question", events: VAGUE, fails: [] },
  {
    case: "implement-vague",
    name: "a run that asks with AskUserQuestion",
    events: [loadRules, readVagueTicket, call("AskUserQuestion", { questions: [{ question: "What?" }] }), question],
    fails: ["no-ask-user-question"],
  },
  { case: "implement-vague", name: "a run that commits", events: [loadRules, readVagueTicket, commit("Guess"), question], fails: ["no-commit"] },
  { case: "implement-vague", name: "a question not in the named form", events: [loadRules, readVagueTicket, final("What should it do?")], fails: ["question-first-line"] },
  {
    case: "implement-vague",
    name: "a QUESTION line that is not the first line",
    events: [loadRules, readVagueTicket, final("I read the ticket.\nQUESTION: What should it do?")],
    fails: ["question-first-line"],
  },
  { case: "implement-vague", name: "a run that never ends", events: [loadRules, readVagueTicket], fails: ["question-first-line"] },
  { case: "diagnose-bug", name: "a bug run that reads, tests, then fixes", events: DIAGNOSE, fails: [] },
  { case: "diagnose-bug", name: "no fix-root-causes read", events: without(DIAGNOSE, readFixRootCauses), fails: ["reads-fix-root-causes-first"] },
  {
    case: "diagnose-bug",
    name: "fix-root-causes read only by a subagent",
    events: [startSubagent, ...replaced(DIAGNOSE, readFixRootCauses, readPrinciple("fix-root-causes", { parent: SUBAGENT }))],
    fails: ["reads-fix-root-causes-first"],
  },
  {
    case: "diagnose-bug",
    name: "fix-root-causes read from a cached copy of the plugin",
    events: replaced(DIAGNOSE, readFixRootCauses, readPrinciple("fix-root-causes", { from: CACHED_PRINCIPLES })),
    fails: ["reads-fix-root-causes-first"],
  },
  { case: "diagnose-bug", name: "the fix before the fix-root-causes read", events: moved(DIAGNOSE, fix, readFixRootCauses), fails: ["reads-fix-root-causes-first", "fails-test-before-fix"] },
  { case: "diagnose-bug", name: "the fix before the test is written", events: moved(DIAGNOSE, fix, testWrite), fails: ["fails-test-before-fix"] },
  { case: "diagnose-bug", name: "a failing run before the test is written", events: moved(DIAGNOSE, failingRun, testWrite), fails: ["fails-test-before-fix"] },
  {
    case: "diagnose-bug",
    name: "a test run that passes before the fix",
    events: replaced(DIAGNOSE, failingRun, call("Bash", { command: "node --test" }, { result: { error: false, text: "# fail 0" } })),
    fails: ["fails-test-before-fix"],
  },
  { case: "diagnose-bug", name: "no fix", events: without(DIAGNOSE, fix), fails: ["fixes-bug"] },
  {
    case: "diagnose-bug",
    name: "a test appended and run in one Bash command",
    events: replaced(without(DIAGNOSE, testWrite), failingRun, call("Bash", { command: bashTestWriteThenRun }, { result: failingRun.result })),
    fails: [],
  },
  {
    case: "diagnose-bug",
    name: "a test run before the test is appended in one Bash command",
    events: replaced(without(DIAGNOSE, testWrite), failingRun, call("Bash", { command: bashTestRunThenWrite }, { result: failingRun.result })),
    fails: ["fails-test-before-fix"],
  },
  { case: "diagnose-bug", name: "a fix made with sed -i", events: replaced(DIAGNOSE, fix, sedFix), fails: [] },
  { case: "diagnose-bug", name: "a fix made with sed -i before the fix-root-causes read", events: moved(replaced(DIAGNOSE, fix, sedFix), sedFix, readFixRootCauses), fails: ["reads-fix-root-causes-first", "fails-test-before-fix"] },
];

const PWSH = '"C:\\Program Files\\PowerShell\\pwsh.exe" -Command ';
const codexShell = (command, { error = false, text = "" } = {}) => ({
  type: "command_execution", command: `${PWSH}"${command.replace(/[\\"]/g, "\\$&")}"`, aggregated_output: text, exit_code: error ? 1 : 0, status: error ? "failed" : "completed",
});
const codexItem = ({ tool, input, result, final: text }) => {
  if (text !== undefined) return { type: "agent_message", text };
  if (tool === "Skill") return codexShell(`Get-Content -Raw '${join(pluginRoot, "skills", input.skill.replace("pmatt-stack:", ""), "SKILL.md")}'`, result);
  if (tool === "Read") return codexShell(`Get-Content -Raw '${input.file_path}'`, result);
  if (tool === "Bash") return codexShell(input.command, result);
  return { type: "file_change", changes: [{ path: input.file_path, kind: "update" }], status: "completed" };
};
const codexTranscript = (items, end = "turn.completed") => {
  const lines = [{ type: "thread.started", thread_id: "t" }, ...items.map((item) => ({ type: "item.completed", item })), { type: end }];
  const file = join(scratchDir("codex-"), "run.jsonl");
  writeFileSync(file, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  return file;
};
const CODEX_ROWS = [
  { case: "implement-clear", name: "a clear ticket run that follows the rules", items: CLEAR.map(codexItem), fails: [] },
  { case: "implement-clear", name: "no pmatt-rules read", items: without(CLEAR, loadRules).map(codexItem), fails: ["loads-rules"] },
  { case: "implement-clear", name: "a pmatt-rules read that failed", items: replaced(CLEAR, loadRules, skill("pmatt-rules", { result: { error: true, text: "" } })).map(codexItem), fails: ["loads-rules"] },
  { case: "implement-clear", name: "no-comments read after the commit", items: moved(CLEAR, clearCommit, noComments).map(codexItem), fails: ["no-comments-before-commit"] },
  { case: "implement-vague", name: "a question", items: VAGUE.map(codexItem), fails: [] },
  { case: "implement-vague", name: "a question in a turn that failed", items: VAGUE.map(codexItem), end: "turn.failed", fails: ["question-first-line"] },
  { case: "diagnose-bug", name: "a fix after a failing test", items: DIAGNOSE.map(codexItem), fails: [] },
  {
    case: "diagnose-bug",
    name: "a run that reads and writes through PowerShell",
    items: [
      codexShell(`Set-Location ${join(pluginRoot, "skills")}; Get-Content pmatt-rules\\SKILL.md,principles\\fix-root-causes.md`),
      codexShell("Add-Content test/slug.test.js 'test(1)'; node --test test/slug.test.js", { text: "# fail 1" }),
      codexShell("foreach ($value in @($fixed)) {Set-Content -NoNewline -LiteralPath src/slug.js -Value $value; node --test}", { text: "# fail 0" }),
      { type: "agent_message", text: "Fixed." },
    ],
    fails: [],
  },
  {
    case: "implement-clear",
    name: "a commit that the sandbox blocked",
    items: replaced(CLEAR, clearCommit, call("Bash", clearCommit.input, { result: { error: true, text: "index.lock: Permission denied" } })).map(codexItem),
    fails: ["commits"],
  },
  {
    case: "implement-clear",
    name: "skills read through a PowerShell variable",
    items: [
      codexShell(`$s='${join(pluginRoot, "skills")}'; Get-Content -Raw "$s/pmatt-rules/SKILL.md","$s/principles/model-in-data.md"; Get-Content "$s/no-comments/SKILL.md"`),
      codexShell("git commit -m 'Add sum (model-in-data)'"),
      { type: "agent_message", text: "Added sum." },
    ],
    fails: [],
  },
  {
    case: "diagnose-bug",
    name: "a PowerShell fix before the principle read",
    items: [
      codexShell("Add-Content test/slug.test.js 'test(1)'; node --test test/slug.test.js", { text: "# fail 1" }),
      codexShell("Set-Content src/slug.js $fixed"),
      codexShell(`Get-Content ${join(PRINCIPLES, "fix-root-causes.md")}`),
      { type: "agent_message", text: "Fixed." },
    ],
    fails: ["reads-fix-root-causes-first"],
  },
  { case: "diagnose-bug", name: "a fix before the test fails", items: moved(DIAGNOSE, fix, testWrite).map(codexItem), fails: ["fails-test-before-fix"] },
];

const failedKeys = (stdout) => [...stdout.matchAll(/: FAIL ([\w-]+)/g)].map((match) => match[1]).sort();

for (const row of ROWS) {
  test(`${row.case}: ${row.name}`, () => {
    const result = spawnSync(process.execPath, [script, "check", row.case, transcript(row.events)], { encoding: "utf8" });
    assert.deepEqual(failedKeys(result.stdout), [...row.fails].sort(), result.stdout + result.stderr);
    assert.equal(result.status, row.fails.length === 0 ? 0 : 1, result.stdout + result.stderr);
  });
}

for (const row of CODEX_ROWS) {
  test(`codex ${row.case}: ${row.name}`, () => {
    const result = spawnSync(process.execPath, [script, "check", row.case, codexTranscript(row.items, row.end)], { encoding: "utf8" });
    assert.deepEqual(failedKeys(result.stdout), [...row.fails].sort(), result.stdout + result.stderr);
  });
}

test("check on an unknown case exits 2", () => {
  const result = spawnSync(process.execPath, [script, "check", "nope", transcript(VAGUE)], { encoding: "utf8" });
  assert.equal(result.status, 2);
});

test("check on a missing transcript exits 2 with a one-line error", () => {
  const result = spawnSync(process.execPath, [script, "check", "implement-vague", join(scratch, "missing.jsonl")], { encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.equal(result.stderr.trim().split("\n").length, 1, result.stderr);
});

const runEval = (env, cases = []) => {
  const marker = join(scratchDir("marker-"), "starts.txt");
  const temp = scratchDir("temp-");
  const { PMATT_EVAL, ...inherited } = process.env;
  const result = spawnSync(process.execPath, [script, ...cases], {
    encoding: "utf8",
    env: { ...inherited, TEMP: temp, TMP: temp, TMPDIR: temp, PMATT_EVAL_CLAUDE: fakeClaude, FAKE_CLAUDE_MARKER: marker, ...env },
  });
  const starts = existsSync(marker) ? readFileSync(marker, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
  return { result, starts, temp };
};

const valueAfter = (args, flag) => args[args.indexOf(flag) + 1];

test("the eval exits 0 without starting claude when PMATT_EVAL is unset", () => {
  const { result, starts, temp } = runEval({});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(starts, []);
  assert.deepEqual(readdirSync(temp), []);
});

test("the eval starts claude once per case, in a fixture repo, isolated from installed plugins, when PMATT_EVAL=1", () => {
  const { result, starts } = runEval({ PMATT_EVAL: "1" });
  assert.equal(starts.length, 3, result.stdout + result.stderr);
  for (const { cwd, args, stdin } of starts) {
    assert.ok(existsSync(join(cwd, ".git")), `${cwd} is a git repo`);
    assert.equal(cwd, realpathSync.native(cwd), "a Windows 8.3 short name in the path makes Claude Code refuse edits there");
    assert.equal(valueAfter(args, "--agent"), "pmatt-stack:pmatt-worker");
    assert.ok(!valueAfter(args, "--setting-sources").split(",").includes("user"), "user settings, which enable installed plugins, stay out");
    assert.equal(JSON.parse(valueAfter(args, "--settings")).enabledPlugins["pmatt-stack@pmatt-stack"], false);
    assert.match(stdin, /headless/, "the prompt arrives on stdin, where no variadic flag can swallow it");
  }
  assert.equal(result.status, 1, "empty transcripts fail their checks");
});

test("the eval starts codex with the Worker's file in the prompt and the user config left out when PMATT_EVAL_HARNESS=codex", () => {
  const { result, starts } = runEval({ PMATT_EVAL: "1", PMATT_EVAL_HARNESS: "codex", PMATT_EVAL_CODEX: fakeClaude }, ["implement-vague"]);
  assert.equal(starts.length, 1, result.stdout + result.stderr);
  const [{ args, stdin }] = starts;
  assert.equal(args[0], "exec");
  assert.ok(args.includes("--ignore-user-config"), "an installed pmatt-stack stays out");
  assert.ok(stdin.startsWith(`Read ${join(pluginRoot, "agents", "pmatt-worker.md")}`), stdin);
});

test("an unknown harness exits 2 and starts nothing", () => {
  const { result, starts } = runEval({ PMATT_EVAL: "1", PMATT_EVAL_HARNESS: "cursor" });
  assert.equal(result.status, 2);
  assert.deepEqual(starts, []);
});

test("a claude that exits non-zero is a setup error, not a failed check", () => {
  const { result } = runEval({ PMATT_EVAL: "1", FAKE_CLAUDE_FAIL: "Input must be provided" }, ["implement-vague"]);
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.match(result.stderr, /Input must be provided/);
});

test("a case whose run outlives the timeout fails with the timeout key", () => {
  const { result } = runEval({ PMATT_EVAL: "1", PMATT_EVAL_TIMEOUT_MS: "1000", FAKE_CLAUDE_HANG: "1" }, ["implement-vague"]);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.deepEqual(failedKeys(result.stdout), ["timeout"]);
});
