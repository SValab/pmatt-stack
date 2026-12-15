import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const calls = fileURLToPath(new URL("../calls.js", import.meta.url));
const logSh = fileURLToPath(new URL("../log.sh", import.meta.url));

const scratch = () => mkdtempSync(join(tmpdir(), "smyw-"));

const assistant = (timestamp, ...blocks) => JSON.stringify({ type: "assistant", timestamp, message: { content: blocks } });
const toolUse = (name, input) => ({ type: "tool_use", id: `toolu_${name}`, name, input });

function runCalls(transcript) {
  const path = join(scratch(), "t.jsonl");
  writeFileSync(path, transcript);
  return spawnSync(process.execPath, [calls, path], { encoding: "utf8" });
}

const CELLS = ["frame", "picked a", "because", "commit 1", "ok"];

function log(file, args, env = {}) {
  const options = args.slice(0, -CELLS.length);
  return spawnSync("bash", [logSh, ...options, file, ...args.slice(-CELLS.length)], {
    encoding: "utf8",
    env: { ...process.env, SMYW_BY: "", ...env },
  });
}

const rows = (file) => readFileSync(file, "utf8").replace(/\n$/, "").split("\n").map((line) => line.split("\t"));

test("calls.js prints one line per tool call with its time, number, tool, and input", () => {
  const result = runCalls([
    JSON.stringify({ type: "user", timestamp: "2026-11-14T20:20:00.000Z", message: { content: "go" } }),
    assistant("2026-11-14T20:20:10.235Z", { type: "thinking", thinking: "hm" }, toolUse("Skill", { skill: "x" })),
    assistant("2026-11-14T20:20:14.482Z", toolUse("Bash", { command: "ls" }), toolUse("Read", { file_path: "a" })),
  ].join("\n"));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trimEnd().split("\n"), [
    '2026-11-14T20:20:10.235Z\t#1\tSkill\t{"skill":"x"}',
    '2026-11-14T20:20:14.482Z\t#2\tBash\t{"command":"ls"}',
    '2026-11-14T20:20:14.482Z\t#3\tRead\t{"file_path":"a"}',
  ]);
});

test("calls.js prints one line per tool call in a Codex transcript", () => {
  const item = (timestamp, payload) => JSON.stringify({ timestamp, ordinal: 1, type: "response_item", payload });
  const result = runCalls([
    JSON.stringify({ timestamp: "2026-12-14T21:39:49.928Z", type: "session_meta", payload: { cwd: "C:\\repo" } }),
    item("2026-12-14T21:39:50.000Z", { type: "message", role: "assistant", content: [] }),
    item("2026-12-14T21:39:55.860Z", { type: "custom_tool_call", call_id: "a", name: "exec", input: "one\ntwo" }),
    item("2026-12-14T21:40:06.214Z", { type: "custom_tool_call_output", call_id: "a", output: [] }),
    item("2026-12-14T21:40:07.981Z", { type: "function_call", call_id: "b", name: "spawn_agent", arguments: '{\n  "task_name": "x"\n}' }),
  ].join("\n"));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trimEnd().split("\n"), [
    '2026-12-14T21:39:55.860Z\t#1\texec\t"one\\ntwo"',
    '2026-12-14T21:40:07.981Z\t#2\tspawn_agent\t{ "task_name": "x" }',
  ]);
});

test("calls.js cuts a long input to 110 characters and keeps it on one line", () => {
  const result = runCalls(assistant("2026-11-14T20:20:10Z", toolUse("Bash", { command: `echo a\n${"x".repeat(300)}` })));
  const [line] = result.stdout.trimEnd().split("\n");
  const input = line.split("\t")[3];
  assert.equal(input, `${JSON.stringify({ command: `echo a\n${"x".repeat(300)}` }).slice(0, 110)}...`);
});

test("calls.js skips a half-written last line", () => {
  const result = runCalls(`${assistant("2026-11-14T20:20:10Z", toolUse("Bash", { command: "ls" }))}\n{"type":"assist`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trimEnd().split("\n").length, 1);
});

test("calls.js with no transcript prints usage and fails", () => {
  const result = spawnSync(process.execPath, [calls], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /usage: calls\.js <transcript\.jsonl>/);
});

test("log.sh starts a new log with a by column and fills it from --by", () => {
  const file = join(scratch(), "decisions.tsv");
  const result = log(file, ["--by", "w-1", ...CELLS]);
  assert.equal(result.status, 0, result.stderr);
  const [header, row] = rows(file);
  assert.deepEqual(header, ["ts", "phase", "decision", "why", "evidence", "result", "by"]);
  assert.deepEqual(row.slice(1), [...CELLS, "w-1"]);
});

test("log.sh takes the author from SMYW_BY, and --by wins over it", () => {
  const file = join(scratch(), "decisions.tsv");
  log(file, CELLS, { SMYW_BY: "env-id" });
  log(file, ["--by", "flag-id", "--at", "2026-01-02T03:04:05.678Z", ...CELLS], { SMYW_BY: "env-id" });
  const [, first, second] = rows(file);
  assert.equal(first[6], "env-id");
  assert.equal(second[6], "flag-id");
  assert.equal(second[0], "2026-01-02T03:04:05Z");
});

test("log.sh leaves the by cell empty with no author", () => {
  const file = join(scratch(), "decisions.tsv");
  log(file, CELLS);
  const [, row] = rows(file);
  assert.equal(row.length, 7);
  assert.equal(row[6], "");
});

test("log.sh keeps an old six-column log at six columns and puts the author in evidence", () => {
  const file = join(scratch(), "decisions.tsv");
  writeFileSync(file, "ts\tphase\tdecision\twhy\tevidence\tresult\r\n2026-01-01T00:00:00Z\tframe\ta\tb\tc\td\r\n");
  const withAuthor = log(file, ["--by", "w-2", ...CELLS]);
  assert.equal(withAuthor.status, 0, withAuthor.stderr);
  log(file, CELLS);
  const [, , authored, anonymous] = rows(file);
  assert.equal(authored.length, 6);
  assert.equal(authored[4], "by w-2; commit 1");
  assert.equal(anonymous.length, 6);
  assert.equal(anonymous[4], "commit 1");
});

test("log.sh strips tabs from the author", () => {
  const file = join(scratch(), "decisions.tsv");
  log(file, ["--by", "w\t3", ...CELLS]);
  const [, row] = rows(file);
  assert.equal(row.length, 7);
  assert.equal(row[6], "w 3");
});

function transcript() {
  const path = join(scratch(), "t.jsonl");
  writeFileSync(path, [
    assistant("2026-11-14T20:20:10.235Z", toolUse("Skill", { skill: "x" })),
    assistant("2026-11-14T20:20:14.482Z", toolUse("Bash", { command: "ls" }), toolUse("Read", { file_path: "a" })),
  ].join("\n"));
  return path;
}

test("log.sh --call takes ts from that call of the transcript", () => {
  const file = join(scratch(), "decisions.tsv");
  const result = log(file, ["--call", "3", "--transcript", transcript(), ...CELLS]);
  assert.equal(result.status, 0, result.stderr);
  const [, row] = rows(file);
  assert.equal(row[0], "2026-11-14T20:20:14Z");
});

test("log.sh --call takes ts from an early call of a transcript with more calls than a pipe holds", () => {
  const path = join(scratch(), "t.jsonl");
  writeFileSync(path, [
    assistant("2026-11-14T20:20:10.235Z", toolUse("Skill", { skill: "x" })),
    ...Array.from({ length: 2000 }, () => assistant("2026-11-14T20:21:00.000Z", toolUse("Bash", { command: "x".repeat(100) }))),
  ].join("\n"));
  const file = join(scratch(), "decisions.tsv");
  const result = log(file, ["--call", "1", "--transcript", path, ...CELLS]);
  assert.equal(result.status, 0, result.stderr);
  const [, row] = rows(file);
  assert.equal(row[0], "2026-11-14T20:20:10Z");
});

test("log.sh warns on four rows within 10 seconds, but not when their times come from --call", () => {
  const timed = join(scratch(), "decisions.tsv");
  const path = transcript();
  const fromCalls = ["1", "2", "3", "3"].map((n) => log(timed, ["--call", n, "--transcript", path, ...CELLS]));
  assert.ok(fromCalls.every((r) => r.status === 0 && r.stderr === ""), fromCalls.map((r) => r.stderr).join(""));
  const untimed = join(scratch(), "decisions.tsv");
  const soon = `${new Date(Date.now() + 5000).toISOString().slice(0, 19)}Z`;
  writeFileSync(untimed, `ts\tphase\tdecision\twhy\tevidence\tresult\tby\n${`${soon}\ta\tb\tc\td\te\t\n`.repeat(3)}`);
  assert.match(log(untimed, CELLS).stderr, /4 rows within 10 seconds/);
});

const rejects = (name, args, ...named) =>
  test(`log.sh refuses ${name} and names the argument`, () => {
    const file = join(scratch(), "decisions.tsv");
    const result = spawnSync("bash", [logSh, ...args(file)], { encoding: "utf8", env: { ...process.env, SMYW_BY: "" } });
    assert.equal(result.status, 1);
    for (const part of named) assert.ok(result.stderr.includes(part), `stderr names ${part}: ${result.stderr}`);
    assert.throws(() => readFileSync(file), "wrote no log");
  });

rejects("a missing cell", (f) => [f, ...CELLS.slice(1)], "got 5 arguments", "takes 6");
rejects("an unknown option", (f) => ["--when", "now", f, ...CELLS], "--when is not an option");
rejects("an option with no value", () => ["--by"], "--by needs a value");
rejects("an empty --at", (f) => ["--at", "", f, ...CELLS], "--at needs a value");
rejects("a bad --at", (f) => ["--at", "09:02", f, ...CELLS], "--at 09:02", "not a UTC ISO 8601 time");
rejects("--call with no --transcript", (f) => ["--call", "2", f, ...CELLS], "--call 2 needs --transcript");
rejects("--transcript with no --call", (f) => ["--transcript", transcript(), f, ...CELLS], "needs --call");
rejects("--call with --at", (f) => ["--at", "2026-01-01T00:00:00Z", "--call", "1", "--transcript", transcript(), f, ...CELLS], "--at and --call");
rejects("a --call that is not a number", (f) => ["--call", "#2", "--transcript", transcript(), f, ...CELLS], "--call #2 is not a call number");
rejects("a --call past the last call", (f) => ["--call", "4", "--transcript", transcript(), f, ...CELLS], "--call 4 is past the last call", "has 3 calls");
rejects("a --transcript it cannot read", (f) => ["--call", "1", "--transcript", join(scratch(), "missing.jsonl"), f, ...CELLS], "--transcript", "missing.jsonl is not a file it can read");
