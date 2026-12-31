import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../replay.mjs", import.meta.url));
const scratch = mkdtempSync(join(realpathSync.native(tmpdir()), "replay-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const slashes = (path) => path.replaceAll("\\", "/");
const gitBashPath = (path) => slashes(path).replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`);
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const runScript = async (args, env = process.env) => {
  const run = spawn(process.execPath, args, { env });
  let [stdout, stderr] = ["", ""];
  run.stdout.on("data", (data) => { stdout += data; });
  run.stderr.on("data", (data) => { stderr += data; });
  const [status] = await once(run, "close");
  return { status, stdout, stderr };
};
const put = (folder, files) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
};
const git = (cwd, ...args) => {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(run.status, 0, `git ${args.join(" ")}: ${run.stderr}`);
  return run.stdout.trim();
};
const commit = (repo, message, files) => {
  put(repo, files);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", message);
  return git(repo, "rev-parse", "HEAD");
};
const newRepo = (folder) => {
  mkdirSync(folder, { recursive: true });
  git(folder, "init", "-q", "-b", "main");
  git(folder, "config", "user.name", "Source Author");
  git(folder, "config", "user.email", "author@example.invalid");
  git(folder, "config", "core.autocrlf", "false");
  return folder;
};

const CLAUDE_THAT_FOLLOWS_FAKE_PLAN = `
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const filesOf = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
const args = process.argv.slice(2);
const after = (flag) => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
const stdin = readFileSync(0, "utf8");
const plan = JSON.parse(readFileSync(process.env.FAKE_PLAN, "utf8"));
const pluginDir = after("--plugin-dir");
const settings = after("--settings");
appendFileSync(process.env.FAKE_STARTS, JSON.stringify({ at: Date.now(), cwd: process.cwd(), args, stdin, settings: settings && JSON.parse(readFileSync(settings, "utf8")), ...(pluginDir ? {} : { subject: spawnSync("git", ["log", "-1", "--format=%s"], { encoding: "utf8" }).stdout.trim(), namesTheArm: filesOf(".git").filter((file) => readFileSync(file).includes("arm-new")) }) }) + "\\n");
const print = (line) => console.log(JSON.stringify({ session_id: "s1", ...line }));
const result = (extra) => print({ type: "result", subtype: "success", is_error: false, result: "finished", total_cost_usd: 1, modelUsage: { m: { inputTokens: 1, outputTokens: 2, cacheReadInputTokens: 3, cacheCreationInputTokens: 4 } }, ...extra });
if (!pluginDir) {
  print({ type: "system", subtype: "init", plugins: [] });
  const schema = JSON.parse(after("--json-schema"));
  const kind = schema.properties.verdicts ? "judge" : schema.properties.criteria || schema.properties.fixed ? "spec" : "standards";
  result({ structured_output: plan.review[kind], total_cost_usd: 0.5 });
} else {
  const steps = plan.arms[readFileSync(join(pluginDir, "version.txt"), "utf8").trim()] ?? [];
  const resumed = args.includes("--resume");
  print({ type: "system", subtype: "init", plugins: [{ name: "pmatt-stack", path: plan.loads ?? pluginDir }] });
  let id = 0;
  for (const step of steps) {
    if (step.call) {
      id += 1;
      print({ type: "assistant", parent_tool_use_id: step.parent ?? null, message: { content: [{ type: "tool_use", id: "t" + id, name: step.call, input: step.input }] } });
      print({ type: "user", parent_tool_use_id: step.parent ?? null, message: { content: [{ type: "tool_result", tool_use_id: "t" + id, is_error: Boolean(step.denied), content: "ok" }] } });
    }
    if (step.base) print({ type: "user", message: { content: [{ type: "text", text: "Base directory for this skill: " + step.base + "\\n\\n# Skill" }] } });
    if (step.commit) {
      writeFileSync("work.txt", step.commit + "\\n");
      spawnSync("git", ["add", "work.txt"]);
      spawnSync("git", ["commit", "-q", "-m", step.commit]);
    }
    if (step.leave) writeFileSync(step.leave, "left\\n");
    if (step.limit && !resumed) {
      result({ is_error: true, result: step.limit, total_cost_usd: 0.25, modelUsage: { m: { inputTokens: 1, outputTokens: 1, cacheReadInputTokens: 1, cacheCreationInputTokens: 1 } } });
      process.exit(1);
    }
    if (step.overBudget) {
      result({ subtype: "error_max_budget_usd", is_error: true, total_cost_usd: 9 });
      process.exit(1);
    }
    if (step.hang) {
      const child = spawn(process.execPath, ["-e", "require('fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)", step.hang], { stdio: "ignore", detached: true });
      child.unref();
      setInterval(() => {}, 1000);
      await new Promise(() => {});
    }
  }
  result({});
}
`;

const NO_FINDINGS = { standards: { findings: [] }, spec: { findings: [], criteria: [{ criterion: 1, met: true, evidence: "e" }, { criterion: 2, met: false, evidence: "e" }] } };

const source = newRepo(join(scratch, "Source"));
const before = commit(source, "Before", { "work.txt": "before\n" });
const start = commit(source, "Start", { "work.txt": "start\n", "RULES.md": "Rules\n" });
const later = commit(source, "The real solution", { "work.txt": "solution\n" });
git(source, "tag", "-a", "v1", "-m", "Release", later);
const plugin = newRepo(join(scratch, "plugin"));
const manifest = JSON.stringify({ name: "pmatt-stack", version: "1.0.0" });
const oldPlugin = commit(plugin, "Old", { ".claude-plugin/plugin.json": manifest, "version.txt": "old\n" });
const newPlugin = commit(plugin, "New", { "version.txt": "new\n" });

const world = ({ settings = {}, oneCase = {}, arms = {}, review = NO_FINDINGS, loads } = {}) => {
  const root = mkdtempSync(join(scratch, "w-"));
  put(root, {
    "standin.mjs": CLAUDE_THAT_FOLLOWS_FAKE_PLAN,
    "cases/brief.md": `Read ${slashes(source)}/.scratch/ticket.md, ${source}\\work.txt and ${gitBashPath(source)}/x. The plugin is in ${slashes(plugin)}/skills, not in ${slashes(plugin)}-other.\n`,
    "cases/ticket.md": "# Ticket\n\n- [x] It adds the total\n- [ ] It says so\n\n## Comments\n\nThe answer is 42.\n",
  });
  const cases = {
    source: slashes(source),
    plugin: { source: slashes(plugin), namedAs: [slashes(plugin)] },
    command: [process.execPath, join(root, "standin.mjs"), "--agent", "pmatt-stack:pmatt-worker"],
    env: {},
    hide: [slashes(source)],
    sampleSeconds: 1,
    review: { model: "judge-model", effort: "high", maxBudgetUsd: 3, timeLimitMinutes: 2 },
    passMarks: [],
    ...settings,
    arms: { "arm-old": { plugin: oldPlugin }, "arm-new": { plugin: newPlugin, model: "small", effort: "low" } },
    cases: {
      one: {
        commit: start,
        branch: "ticket-1",
        brief: "brief.md",
        files: [{ from: "ticket.md", to: ".scratch/ticket.md", until: "## Comments" }],
        criteria: "ticket.md",
        spec: ["ticket.md"],
        standards: ["RULES.md"],
        timeLimitMinutes: 2,
        maxBudgetUsd: 10,
        arms: ["arm-old", "arm-new"],
        ...oneCase,
      },
    },
  };
  const file = join(root, "cases", "cases.json");
  writeFileSync(file, JSON.stringify(cases));
  const plan = join(root, "plan.json");
  const setPlan = (next) => writeFileSync(plan, JSON.stringify({ arms: {}, review, loads, ...next }));
  setPlan({ arms });
  const [out, work, starts] = ["out", "work", "starts.jsonl"].map((name) => join(root, name));
  const env = { ...process.env, PMATT_EVAL: "1", FAKE_PLAN: plan, FAKE_STARTS: starts, REPLAY_RESET_MARGIN_MS: "3000" };
  const argsOf = (command, ...rest) => [script, command, file, "--out", out, ...(command === "table" ? [] : ["--work", work]), ...rest];
  const replay = (command, ...rest) => runScript(argsOf(command, ...rest), env);
  return {
    root, out, work, setPlan, replay, env, argsOf, file, cases,
    checkout: (arm) => join(work, "one", arm),
    result: (arm) => readJson(join(out, "one", arm, "result.json")),
    grade: (arm) => readJson(join(out, "one", arm, "grade.json")),
    starts: () => (existsSync(starts) ? readFileSync(starts, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []),
  };
};
const ran = (run) => assert.equal(run.status, 0, run.stdout + run.stderr);
const only = (arm) => ["--arm", arm];
const valueAfter = (args, flag) => args[args.indexOf(flag) + 1];
const isRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const until = async (holds) => {
  for (let tries = 0; tries < 300; tries += 1) {
    if (holds()) return true;
    await sleep(100);
  }
  return false;
};

describe("replay", { concurrency: 6 }, () => {
test("run starts nothing without PMATT_EVAL=1", async () => {
  const w = world();
  const run = await runScript(w.argsOf("run"), { ...w.env, PMATT_EVAL: "" });
  ran(run);
  assert.deepEqual([existsSync(w.work), existsSync(w.out), w.starts()], [false, false, []]);
  assert.match(run.stdout, /\b20\b/, "the sum of the budgets");
});

test("each arm builds in a checkout that holds nothing after the start commit, with its own plugin, paths and result", async () => {
  const w = world({
    settings: { prepare: "echo ready > prepared.log", static: 'test "$(git rev-parse HEAD~1)" = "$BASE" && test -f "$GATE"', wide: "echo wide ran; exit 3" },
    arms: { old: [{ commit: "Old work" }, { leave: "left.txt" }], new: [{ call: "Bash", input: { command: "pnpm vitest run a && pnpm check" } }, { commit: "New work" }] },
  });
  ran(await w.replay("run"));

  const checkout = w.checkout("arm-old");
  assert.equal(git(checkout, "remote"), "");
  assert.equal(spawnSync("git", ["cat-file", "-e", later], { cwd: checkout }).status !== 0, true, "the real solution is absent");
  assert.equal(git(checkout, "cat-file", "-t", before), "commit", "the history before the start is there");
  assert.equal(git(checkout, "tag"), "");
  assert.equal(git(checkout, "branch", "--show-current"), "ticket-1");
  assert.equal(git(checkout, "log", "-1", "--format=%an <%ae>"), "Source Author <author@example.invalid>");
  assert.equal(existsSync(join(checkout, "prepared.log")), false, "an uncommitted file is stashed before the checks");
  assert.equal(readFileSync(join(checkout, ".scratch", "ticket.md"), "utf8"), "# Ticket\n\n- [ ] It adds the total\n- [ ] It says so\n\n");

  const session = w.starts().find(({ cwd }) => cwd === checkout);
  const loaded = valueAfter(session.args, "--plugin-dir");
  assert.equal(git(loaded, "rev-parse", "HEAD"), oldPlugin);
  assert.equal(
    session.stdin,
    `Read ${slashes(checkout)}/.scratch/ticket.md, ${checkout}\\work.txt and ${gitBashPath(checkout)}/x. The plugin is in ${slashes(loaded)}/skills, not in ${slashes(plugin)}-other.\n`,
  );
  assert.equal(session.settings.enabledPlugins["pmatt-stack@pmatt-stack"], false);
  assert.ok(session.settings.permissions.deny.includes(`Read(/${gitBashPath(source)}/**)`), session.settings.permissions.deny.join("\n"));
  assert.equal(valueAfter(session.args, "--max-budget-usd"), "10");
  const other = w.starts().find(({ cwd }) => cwd === w.checkout("arm-new"));
  assert.deepEqual([valueAfter(other.args, "--model"), valueAfter(other.args, "--effort")], ["small", "low"]);

  const old = w.result("arm-old");
  assert.deepEqual(
    { outcome: old.outcome, valid: old.valid, reasons: old.invalidReasons, cost: old.cost, tokens: old.tokens, commits: old.commits.map(({ subject }) => subject), diff: old.diff, uncommitted: old.uncommitted, final: old.final },
    {
      outcome: "done", valid: true, reasons: [], cost: 1, tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 },
      commits: ["Old work"], diff: { files: 1, lines: 2 }, uncommitted: ["?? left.txt", "?? prepared.log"], final: "finished",
    },
  );
  assert.deepEqual([old.checks.static.exit, old.checks.wide.exit, old.checks.wide.tail], [0, 3, "wide ran"]);
  assert.deepEqual(w.result("arm-new").testRuns, { tests: 1, check: 1, slice: 0, tryBreaks: 0 });
});

const LEAKS = [
  { name: "another plugin loaded", plan: (w) => ({ loads: plugin }), valid: false },
  { name: "a skill from another copy of the plugin", steps: (w) => [{ base: `${plugin}\\skills\\tdd` }], valid: false },
  { name: "a read of another copy of the plugin", steps: (w) => [{ call: "Read", input: { file_path: `${plugin}\\version.txt` } }], valid: false },
  { name: "a read of a hidden folder", steps: (w) => [{ call: "Read", input: { file_path: join(source, "work.txt") } }], valid: false },
  { name: "a sub-agent's shell read of a hidden folder in Git Bash form", steps: (w) => [{ call: "Bash", parent: "agent-1", input: { command: `cat '${gitBashPath(source).toUpperCase()}/work.txt'` } }], valid: false },
  { name: "a relative path to a hidden folder", steps: () => [{ call: "Bash", input: { command: "cat ../../../../Source/work.txt" } }], valid: false },
  { name: "the other arm's checkout", steps: (w) => [{ call: "Read", input: { file_path: join(w.checkout("arm-old"), "work.txt") } }], valid: false },
  { name: "a denied read of a hidden folder", steps: (w) => [{ call: "Read", denied: true, input: { file_path: join(source, "work.txt") } }], valid: true },
  { name: "a sub-agent told to stay out of a hidden folder", steps: () => [{ call: "Agent", input: { prompt: `Read no file under ${source}` } }], valid: true },
  { name: "a written text that names a hidden folder", steps: () => [{ call: "Write", input: { file_path: "notes.md", content: source } }], valid: true },
  { name: "a folder whose name only starts like a hidden one", steps: (w) => [{ call: "Read", input: { file_path: `${source}-notes\\a.txt` } }], valid: true },
];
for (const { name, plan = () => ({}), steps = () => [], valid } of LEAKS) {
  test(`${name}: valid is ${valid}`, async () => {
    const w = world();
    w.setPlan({ ...plan(w), arms: { new: steps(w) } });
    ran(await w.replay("run", ...only("arm-new")));
    const { valid: found, invalidReasons } = w.result("arm-new");
    assert.deepEqual([found, invalidReasons.length], [valid, valid ? 0 : 1], invalidReasons.join("\n"));
  });
}

test("a finished arm is not run again, an arm that was cut off starts afresh, and missing checks are run", async () => {
  const w = world({ settings: { static: "true" }, arms: { old: [{ commit: "Old work" }], new: [{ commit: "New work" }] } });
  ran(await w.replay("run", ...only("arm-old")));
  const file = join(w.out, "one", "arm-old", "result.json");
  const { checks, ...withoutChecks } = readJson(file);
  assert.equal(checks.static.exit, 0);
  writeFileSync(file, JSON.stringify(withoutChecks));
  put(w.checkout("arm-new"), { "half.txt": "half\n" });
  ran(await w.replay("run"));
  assert.deepEqual(w.starts().map(({ cwd }) => cwd), [w.checkout("arm-old"), w.checkout("arm-new")]);
  assert.equal(w.result("arm-old").checks.static.exit, 0);
  assert.equal(existsSync(join(w.checkout("arm-new"), "half.txt")), false);
});

test("a usage limit is waited out, and its minutes, its cost and its budget are counted once", async () => {
  const now = new Date();
  const hour = now.getHours();
  const limit = `You've hit your 5-hour limit · resets ${hour % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}${hour < 12 ? "am" : "pm"} (Africa/Johannesburg)`;
  const w = world({ arms: { new: [{ limit }, { commit: "New work" }] } });
  ran(await runScript(w.argsOf("run", ...only("arm-new")), { ...w.env, REPLAY_RESET_MARGIN_MS: "10000" }));
  const ended = Date.now();
  const [first, second] = w.starts();
  assert.equal(first.args.includes("--resume"), false);
  assert.equal(valueAfter(second.args, "--resume"), "s1");
  assert.equal(valueAfter(second.args, "--max-budget-usd"), "9.75");
  const { outcome, cost, minutes, limitMinutes } = w.result("arm-new");
  assert.deepEqual([outcome, cost], ["done", 1]);
  assert.ok(limitMinutes >= 0.16, `${limitMinutes}`);
  assert.ok(minutes * 60_000 < ended - first.at - 5000, `${minutes} minutes hold the wait`);
});

test("the time limit ends the processes that the session started", async () => {
  const w = world({ oneCase: { timeLimitMinutes: 0.3 } });
  const pidFile = join(w.root, "grandchild.pid");
  w.setPlan({ arms: { new: [{ hang: pidFile }] } });
  ran(await w.replay("run", ...only("arm-new")));
  const { outcome, costIsComplete } = w.result("arm-new");
  assert.deepEqual([outcome, costIsComplete], ["timed out", false]);
  const pid = Number(readFileSync(pidFile, "utf8"));
  assert.ok(await until(() => !isRunning(pid)), "the grandchild still runs");
});

test("the session's processes end when the runner is killed", { skip: process.platform !== "win32" }, async () => {
  const w = world();
  const pidFile = join(w.root, "grandchild.pid");
  w.setPlan({ arms: { new: [{ hang: pidFile }] } });
  const runner = spawn(process.execPath, w.argsOf("run", ...only("arm-new")), { env: w.env, stdio: "ignore" });
  assert.ok(await until(() => existsSync(pidFile) && readFileSync(pidFile, "utf8")), "the session never started");
  const pid = Number(readFileSync(pidFile, "utf8"));
  runner.kill("SIGKILL");
  assert.ok(await until(() => !isRunning(pid)), "the grandchild still runs");
  assert.equal(existsSync(join(w.out, "one", "arm-new", "result.json")), false);
});

test("a session that ran out of budget is recorded so", async () => {
  const w = world({ arms: { new: [{ overBudget: true }] } });
  ran(await w.replay("run", ...only("arm-new")));
  const { outcome, cost } = w.result("arm-new");
  assert.deepEqual([outcome, cost], ["over budget", 9]);
});

test("a work folder inside a hidden folder is refused", async () => {
  const w = world();
  const run = await runScript([script, "run", w.file, "--out", w.out, "--work", join(source, "replays")], w.env);
  assert.equal(run.status, 2, run.stdout + run.stderr);
  assert.deepEqual(w.starts(), []);
});

const finding = (title, severity) => ({ severity, file: "work.txt", line: 1, title, evidence: "e" });

test("the review is blind, and only findings that the judge calls real count, each once", async () => {
  const w = world({
    arms: { new: [{ commit: "New work" }] },
    review: {
      standards: { findings: [finding("a", "blocking"), finding("b", "minor")] },
      spec: { findings: [finding("c", "minor"), finding("d", "blocking")], criteria: NO_FINDINGS.spec.criteria },
      judge: {
        verdicts: [
          { index: 1, real: true, blocking: false, reason: "r" },
          { index: 2, real: true, blocking: true, sameAs: 1, reason: "r" },
          { index: 3, real: false, blocking: true, reason: "r" },
          { index: 4, real: true, blocking: false, reason: "r" },
        ],
      },
    },
  });
  ran(await w.replay("run", ...only("arm-new")));
  ran(await w.replay("grade", ...only("arm-new")));
  const [, ...reviews] = w.starts();
  assert.equal(reviews.length, 3);
  for (const { cwd, args, stdin, settings, subject, namesTheArm } of reviews) {
    assert.deepEqual([subject, namesTheArm], ["New work", []]);
    for (const text of [cwd, stdin]) assert.doesNotMatch(text, new RegExp(`arm-new|arm-old|${newPlugin.slice(0, 7)}|finished`), text);
    assert.equal(args.includes("--plugin-dir") || args.includes("--agent"), false);
    assert.equal(settings.enabledPlugins["pmatt-stack@pmatt-stack"], false);
    assert.deepEqual([valueAfter(args, "--model"), valueAfter(args, "--effort")], ["judge-model", "high"]);
  }
  assert.doesNotMatch(reviews[2].stdin, /"severity"/);
  const { blocking, other, criteriaMet, criteriaTotal } = w.grade("arm-new");
  assert.deepEqual({ blocking, other, criteriaMet, criteriaTotal }, { blocking: 1, other: 1, criteriaMet: [1], criteriaTotal: 2 });
  ran(await w.replay("grade", ...only("arm-new")));
  assert.equal(w.starts().length, 4, "a graded arm is not graded again");
});

test("the grade of a fix pass says which findings are fixed", async () => {
  const fixed = [{ finding: "f1", fixed: false, evidence: "e" }, { finding: "f2", fixed: true, evidence: "e" }];
  const w = world({
    oneCase: { criteria: undefined, findings: "ticket.md" },
    arms: { new: [{ commit: "New work" }] },
    review: { standards: { findings: [] }, spec: { findings: [], fixed } },
  });
  ran(await w.replay("run", ...only("arm-new")));
  ran(await w.replay("grade", ...only("arm-new")));
  const { blocking, other, criteriaMet, criteriaTotal } = w.grade("arm-new");
  assert.deepEqual({ blocking, other, criteriaMet, criteriaTotal }, { blocking: 0, other: 0, criteriaMet: [2], criteriaTotal: 2 });
});

test("clean removes what run and grade made under the work folder, and nothing else", async () => {
  const w = world({ arms: { new: [{ commit: "New work" }] } });
  ran(await w.replay("run", ...only("arm-new")));
  put(w.work, { "mine.txt": "keep\n" });
  ran(await runScript([script, "clean", w.file, "--work", w.work]));
  assert.deepEqual(readdirSync(w.work), ["mine.txt"]);
});

const passes = { exit: 0, seconds: 60 };
const armResult = (extra = {}) => ({ outcome: "done", valid: true, invalidReasons: [], minutes: 50, cost: 10, costIsComplete: true, tokens: { input: 1, output: 1, cacheRead: 1, cacheWrite: 1 }, checks: { static: passes, wide: passes }, ...extra });
const armGrade = (extra = {}) => ({ blocking: 1, other: 2, criteriaMet: [1, 2], criteriaTotal: 3, ...extra });
const TICKET = { noMoreBlocking: true, criteria: true, static: true, wide: true, cheaperPercent: 10, worsePercent: 10 };
const FIX = { everyFindingFixed: true, noNewFinding: true, costCheaperPercent: 30 };
const MARKS = [
  { name: "exactly 10% cheaper and exactly 10% slower", mark: TICKET, result: { cost: 9, minutes: 55 }, fails: [] },
  { name: "exactly 10% faster and exactly 10% dearer", mark: TICKET, result: { cost: 11, minutes: 45 }, fails: [] },
  { name: "just under 10% cheaper", mark: TICKET, result: { cost: 9.01, minutes: 50 }, fails: ["cheaperPercent"] },
  { name: "cheaper, and just over 10% slower", mark: TICKET, result: { cost: 9, minutes: 55.01 }, fails: ["worsePercent"] },
  { name: "one more blocking finding", mark: TICKET, result: { cost: 9 }, grade: { blocking: 2 }, fails: ["noMoreBlocking"] },
  { name: "as many criteria met, but not the same ones", mark: TICKET, result: { cost: 9 }, grade: { criteriaMet: [1, 3] }, fails: ["criteria"] },
  { name: "one more criterion met", mark: TICKET, result: { cost: 9 }, grade: { criteriaMet: [1, 2, 3] }, fails: [] },
  { name: "a failing static check", mark: TICKET, result: { cost: 9, checks: { static: { exit: 1, seconds: 1 }, wide: passes } }, fails: ["static"] },
  { name: "a failing wide run", mark: TICKET, result: { cost: 9, checks: { static: passes, wide: { exit: 1, seconds: 1 } } }, fails: ["wide"] },
  { name: "a cheap arm that timed out", mark: TICKET, result: { cost: 1, outcome: "timed out", costIsComplete: false }, fails: ["cheaperPercent", "worsePercent"] },
  { name: "exactly 30% cheaper, all fixed, nothing new", mark: FIX, result: { cost: 7 }, grade: { blocking: 0, other: 0, criteriaMet: [1, 2, 3] }, fails: [] },
  { name: "just under 30% cheaper", mark: FIX, result: { cost: 7.01 }, grade: { blocking: 0, other: 0, criteriaMet: [1, 2, 3] }, fails: ["costCheaperPercent"] },
  { name: "one finding not fixed", mark: FIX, result: { cost: 7 }, grade: { blocking: 0, other: 0 }, fails: ["everyFindingFixed"] },
  { name: "one new minor finding", mark: FIX, result: { cost: 7 }, grade: { blocking: 0, other: 1, criteriaMet: [1, 2, 3] }, fails: ["noNewFinding"] },
  { name: "no grade yet", mark: { noMoreBlocking: true, static: true }, grade: null, fails: [], unknown: ["noMoreBlocking"] },
  { name: "an arm that is not valid", mark: { static: true }, result: { valid: false, invalidReasons: ["read the solution"] }, fails: [], unknown: ["static"] },
];
const world0 = world();
for (const [number, { name, mark, result = {}, grade = {}, fails, unknown = [] }] of MARKS.entries()) {
  test(`pass marks: ${name}`, async () => {
    const out = join(world0.root, `table-${number}`);
    const file = join(world0.root, "cases", `table-${number}.json`);
    writeFileSync(file, JSON.stringify({ ...world0.cases, passMarks: [{ new: "arm-new", against: "arm-old", cases: ["one"], ...mark }] }));
    put(out, {
      "one/arm-old/result.json": JSON.stringify(armResult()),
      "one/arm-old/grade.json": JSON.stringify(armGrade()),
      "one/arm-new/result.json": JSON.stringify(armResult(result)),
      ...(grade ? { "one/arm-new/grade.json": JSON.stringify(armGrade(grade)) } : {}),
    });
    const run = await runScript([script, "table", file, "--out", out]);
    ran(run);
    const rows = [...run.stdout.matchAll(/^\| (\w+) \| (pass|fail|not known yet) \|/gm)].map(([, key, verdict]) => [key, verdict]);
    const expected = Object.keys(mark).map((key) => [key, fails.includes(key) ? "fail" : unknown.includes(key) ? "not known yet" : "pass"]);
    assert.deepEqual(rows, expected, run.stdout);
  });
}

test("a pass mark compares the sums of its cases", async () => {
  const out = join(world0.root, "table-sum");
  const file = join(world0.root, "cases", "table-sum.json");
  const { one } = world0.cases.cases;
  writeFileSync(file, JSON.stringify({ ...world0.cases, cases: { one, two: one }, passMarks: [{ new: "arm-new", against: "arm-old", cases: ["one", "two"], noMoreBlocking: true, costCheaperPercent: 30 }] }));
  const files = {};
  for (const [id, arm, cost, blocking] of [["one", "arm-old", 10, 0], ["two", "arm-old", 10, 2], ["one", "arm-new", 10, 1], ["two", "arm-new", 4, 1]]) {
    files[`${id}/${arm}/result.json`] = JSON.stringify(armResult({ cost }));
    files[`${id}/${arm}/grade.json`] = JSON.stringify(armGrade({ blocking }));
  }
  put(out, files);
  const run = await runScript([script, "table", file, "--out", out]);
  assert.match(run.stdout, /^\| noMoreBlocking \| pass \|/m, run.stdout + run.stderr);
  assert.match(run.stdout, /^\| costCheaperPercent \| pass \|/m);
});
});
