import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { compareVersions, scoreJobs } from "../scorecard.mjs";

const scratch = mkdtempSync(join(tmpdir(), "scorecard-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 5 }));

const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

const at = (minute) => new Date(Date.UTC(2030, 0, 1) + minute * 60_000).toISOString();
let lastId = 0;
const says = (minute, content, { id = `message-${++lastId}`, usage, model = "claude-test" } = {}) => ({ type: "assistant", timestamp: at(minute), message: { id, model, usage, content } });
const hears = (minute, content) => ({ type: "user", timestamp: at(minute), message: { content } });
const calls = (minute, name, input, body, { is_error, until = minute } = {}) => {
  const id = `toolu_${++lastId}`;
  return [says(minute, [{ type: "tool_use", id, name, input }]), hears(until, [{ type: "tool_result", tool_use_id: id, content: body, is_error }])];
};
const bash = (minute, command, body, options) => calls(minute, "Bash", { command }, body, options);
const vitest = (files, { failed = 0, seconds = 10 } = {}) => ` Test Files  ${failed ? `${failed} failed | ` : ""}${files - failed} passed (${files})\n      Tests  9 passed (9)\n   Duration  ${seconds}s (tests 90%)`;

const project = (jobs) => {
  const root = mkdtempSync(join(scratch, "project-"));
  for (const [name, { events = [], agents = {}, start = 0, order, result }] of Object.entries(jobs)) {
    const session = join(root, "transcripts", "my-app", `session-${name}`);
    const lines = (entries) => entries.map((entry) => `${JSON.stringify(entry)}\n`).join("");
    write(`${session}.jsonl`, lines([hears(start, `# Job ${name}\nBuild it.`), ...events]));
    for (const [agent, { description, entries }] of Object.entries(agents)) {
      write(join(session, "subagents", `agent-${agent}.jsonl`), lines(entries));
      write(join(session, "subagents", `agent-${agent}.meta.json`), JSON.stringify({ description }));
    }
    if (order) write(join(root, "jobs", name, "job.json"), JSON.stringify(order));
    if (result) write(join(root, "jobs", name, "out", "result.json"), JSON.stringify(result));
  }
  return {
    transcripts: [{ folder: join(root, "transcripts"), name: "my-app" }],
    jobs: join(root, "jobs"),
    jobPattern: "^(?<phase>\\w+)-\\d+-(?<role>impl|fix)-(?<ticket>\\d+)$",
  };
};

const scoreOf = async (events, more = {}) => {
  const [score] = await scoreJobs(project({ "p1-01-impl-07": { events, ...more } }));
  return score;
};

test("usage counts once per message id, and sub-agents add their cost", async () => {
  const usage = (output) => ({ input_tokens: 1000, cache_read_input_tokens: 20_000, cache_creation_input_tokens: 5000, cache_creation: { ephemeral_1h_input_tokens: 4000 }, output_tokens: output });
  const score = await scoreOf([says(1, [], { id: "a", usage: usage(1) }), says(1, [], { id: "a", usage: usage(200) })], {
    agents: { one: { description: "Look for files", entries: [says(1, [], { id: "b", usage: { input_tokens: 500, output_tokens: 100 } })] } },
  });
  assert.deepEqual(score.tokens, { input: 1500, cacheRead: 20_000, cacheWrite5m: 1000, cacheWrite1h: 4000, output: 300 });
  assert.equal(score.cost, 0.013);
});

test("minutes at a usage limit stay out of the minutes", async () => {
  const limit = says(10, [{ type: "text", text: "You've hit your 5-hour limit" }], { model: "<synthetic>" });
  const score = await scoreOf([says(5, []), limit, hears(39, "Go on."), says(40, []), says(50, [])]);
  assert.equal(score.minutes, 20);
  assert.equal(score.limitMinutes, 30);
});

test("reading splits at the first edit of the product, not of a note in .scratch", async () => {
  const score = await scoreOf([
    ...calls(1, "Read", { file_path: "/app/a.ts" }, "x".repeat(3000)),
    ...calls(2, "Write", { file_path: "/app/.scratch/note.md" }, ""),
    ...calls(3, "Read", { file_path: "/app/b.ts" }, "x".repeat(1000)),
    ...calls(4, "Edit", { file_path: "/app/a.ts" }, ""),
    ...calls(5, "Read", { file_path: "/app/c.ts" }, "x".repeat(2000)),
  ]);
  assert.deepEqual([score.readBeforeEdit, score.readTotal, score.minutesBeforeEdit], [4, 6, 4]);
});

test("a run is wide by its flag or by its size", async () => {
  const score = await scoreOf([
    ...bash(1, "pnpm vitest run --changed main", vitest(12, { seconds: 11 })),
    ...bash(2, "pnpm vitest related --run a.ts", vitest(13, { seconds: 12 })),
    ...bash(3, "pnpm vitest run packages", vitest(100, { failed: 2, seconds: 13 })),
    ...bash(4, "pnpm vitest run a.test.ts", vitest(1, { seconds: 14 })),
  ]);
  assert.deepEqual(score.testRuns.wide, { runs: 3, files: 125, seconds: 36, failed: 1 });
  assert.equal(score.testRuns.named.files, 1);
  assert.equal(score.wideRunsFailed, 1);
});

test("a test script of the project counts like the runner that it starts", async () => {
  const score = await scoreOf([
    ...bash(1, "node gate.mjs -- pnpm tests --changed main", vitest(12, { failed: 1, seconds: 11 })),
    ...bash(2, "npm run test -- --changed main", vitest(13, { seconds: 12 })),
    ...bash(3, "pnpm tests a.test.ts", vitest(1, { seconds: 14 })),
  ]);
  assert.deepEqual(score.testRuns, { wide: { runs: 2, files: 25, seconds: 23, failed: 1 }, named: { runs: 1, files: 1, seconds: 14, failed: 0 } });
});

test("a wide run inside final-checks.mjs takes its time and its result from the digest", async () => {
  const command = "node final-checks.mjs 'static=pnpm check lint' 'affected=node gate.mjs -- pnpm tests --changed main'";
  const score = await scoreOf([
    ...bash(1, command, "checks on abc\npass: static, 90 s\nfailed: affected, 480 s, all output in affected.log\n  FAIL a.test.ts", { is_error: true, until: 10 }),
    ...bash(11, command, "checks on def\nfailed: static, 90 s, all output in static.log\npass: affected, 420 s", { is_error: true, until: 19 }),
  ]);
  assert.deepEqual(score.testRuns.wide, { runs: 2, files: 0, seconds: 900, failed: 1 });
});

test("the shards of a wide run are one run, and a second look at a log adds nothing", async () => {
  const score = await scoreOf([
    ...bash(1, "vitest run --changed main --shard=1/2 > one.log", "Command running in background with ID: b1"),
    ...bash(2, "vitest run --changed main --shard=2/2 > two.log", "Command running in background with ID: b2"),
    ...bash(3, "tail one.log", vitest(60, { seconds: 20 })),
    ...bash(4, "tail one.log", vitest(60, { seconds: 20 })),
    ...bash(5, "tail two.log", vitest(61, { failed: 1, seconds: 30 })),
  ]);
  assert.deepEqual(score.testRuns.wide, { runs: 1, files: 121, seconds: 50, failed: 1 });
});

test("queues, merges, breaks, slots and denials are counted", async () => {
  const score = await scoreOf([
    ...bash(1, "node heavy-gate.mjs --cores 2 -- vitest run a.test.ts", "heavy-gate: took 2 of 8 cores after 90 s"),
    ...bash(2, "git -C . merge main", "CONFLICT (content): a.ts\nCONFLICT (content): b.ts"),
    ...bash(3, 'git commit -m "after the merge of main"', ""),
    ...bash(4, "node try-breaks.mjs list.json -- vitest run a.test.ts", "caught: one\ncaught: two\nsurvived: three"),
    ...bash(5, "node slot.mjs acquire cell && node slot.mjs acquire cell", "1\n1"),
    ...bash(6, "rm -rf /", "PreToolUse:Bash hook error: not allowed", { is_error: true }),
    ...bash(7, "false", "Exit code 1\npermission denied for table a", { is_error: true }),
  ]);
  assert.deepEqual([score.gateMinutes, score.merges, score.conflicts, score.slotsTaken, score.denied], [1.5, 1, 2, 1, 1]);
  assert.deepEqual(score.breaks, { caught: 2, survived: 1 });
});

test("blocking findings come from the job's own review and from the findings file", async () => {
  const report = says(3, [{ type: "tool_use", id: "handback", name: "SubagentHandback", input: { message: "- [blocking] one\n- [blocking] two\n- [garden] three" } }]);
  const settings = project({ "p1-01-impl-07": { events: [says(4, [])], agents: { one: { description: "Spec review", entries: [report] } } } });
  const findings = join(settings.jobs, "{phase}", "fix-{ticket}.md");
  write(join(settings.jobs, "p1", "fix-07.md"), "1. [blocking] one\n2. [garden] two\n");
  const [score] = await scoreJobs({ ...settings, findings });
  assert.deepEqual([score.ownReviewBlocking, score.reviewBlocking], [2, 1]);
});

test("the plugin comes from result.json, then job.json, then versions", async () => {
  const settings = project({
    "p1-01-impl-01": { start: 0 },
    "p1-02-impl-02": { start: 10 },
    "p1-03-impl-03": { start: 20 },
    "p1-04-impl-04": { start: 30, order: { plugin: "ddddddd" } },
    "p1-05-impl-05": { start: 40, order: { plugin: "ddddddd" }, result: { plugin: "eeeeeee0123456789" } },
  });
  const versions = [{ until: "p1-01-impl-01", plugin: "aaaaaaa" }, { until: at(20), plugin: "bbbbbbb" }, { plugin: "ccccccc" }];
  const scores = await scoreJobs({ ...settings, versions });
  assert.deepEqual(scores.map(({ plugin }) => plugin), ["aaaaaaa", "bbbbbbb", "ccccccc", "ddddddd", "eeeeeee"]);
  assert.deepEqual(scores.map(({ finished }) => finished), [true, true, true, false, true]);
});

test("a comparison sets the medians of finished jobs side by side", async () => {
  const job = (plugin, minutes, isFinished = true) => ({ events: [says(minutes, [])], order: { plugin }, ...(isFinished && { result: { plugin } }) });
  const settings = project({
    "p1-01-impl-01": job("aaaaaaa", 40),
    "p1-02-impl-02": job("aaaaaaa", 60),
    "p1-03-impl-03": job("bbbbbbb", 25),
    "p1-04-impl-04": job("bbbbbbb", 500, false),
    "p1-05-fix-01": job("aaaaaaa", 10),
  });
  const [impl, ...others] = compareVersions(await scoreJobs(settings), "aaaaaaa", "bbbbbbb");
  assert.deepEqual(others, []);
  assert.deepEqual([impl.role, impl.jobs, impl.canShowAQuarterLessCost], ["impl", [2, 1], false]);
  assert.deepEqual(impl.rows.find(({ name }) => name === "Minutes"), { name: "Minutes", was: 50, is: 25, percent: -50 });
});
