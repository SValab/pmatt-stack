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
