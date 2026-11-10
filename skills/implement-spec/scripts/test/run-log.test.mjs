import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../run-log.mjs", import.meta.url));

const LOG = `# Run log: demo

## Facts

- No remote.

## Uncovered patterns

| # | Pattern | Owner |
|---|---|---|
| 1 | something | ticket 01 |

## Agents

| Seq | Agent id | Role | Ticket | Branch | Worktree | State | Started | Stuck after |
|---|---|---|---|---|---|---|---|---|
| 01 | aaa111 | explorer | all | - | - | running | 2026-11-10 | 25 min |
| - | bbb222 | review-spec | 02 | - | - | running | 2026-11-10 | 15 min |

## Merges

| Ticket | Branch | Kind | Sha | Suite |
|---|---|---|---|---|

## Live systems touched

(none)
`;

const logFile = (text = LOG) => {
  const file = join(mkdtempSync(join(tmpdir(), "run-log-")), "run-log.md");
  writeFileSync(file, text);
  return file;
};

const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
const runInZone = (zone, ...args) =>
  spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env: { ...process.env, TZ: zone } });

test("set-state on an unknown agent id exits non-zero and leaves the file unchanged", () => {
  const file = logFile();
  const before = readFileSync(file);
  const result = run(file, "set-state", "nope", "done");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /nope/);
  assert.deepEqual(readFileSync(file), before);
});

test("set-state replaces only the matching agent's State cell", () => {
  const file = logFile();
  const result = run(file, "set-state", "bbb222", "done (reviews/02-spec.md)");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(file, "utf8"),
    LOG.replace(
      "| - | bbb222 | review-spec | 02 | - | - | running |",
      "| - | bbb222 | review-spec | 02 | - | - | done (reviews/02-spec.md) |",
    ),
  );
});

test("set-state matches the whole id, not a prefix", () => {
  const file = logFile();
  const before = readFileSync(file);
  assert.notEqual(run(file, "set-state", "aaa", "done").status, 0);
  assert.deepEqual(readFileSync(file), before);
});

test("a missing Agents table exits non-zero and leaves the file unchanged", () => {
  const text = "# Run log\n\n## Facts\n\n- none\n";
  const file = logFile(text);
  assert.notEqual(run(file, "set-state", "aaa111", "done").status, 0);
  assert.notEqual(run(file, "add-agent", "ccc333", "implementer", "03", "b", "w", "60 min").status, 0);
  assert.notEqual(run(file, "add-merge", "03", "b", "fast-forward", "abc1234", "pass").status, 0);
  assert.equal(readFileSync(file, "utf8"), text);
});

test("add-agent appends a running row with the next Seq and today's date", () => {
  const file = logFile();
  // A zone 12 or 14 hours from UTC puts the local date a day away from the UTC date, whatever the hour.
  const hours = new Date().getUTCHours() < 12 ? -12 : 14;
  const zone = hours < 0 ? "Etc/GMT+12" : "Etc/GMT-14";
  const result = runInZone(zone, file, "add-agent", "ccc333", "implementer", "03", "desk-retro-03", ".worktrees\\x", "60 min");
  assert.equal(result.status, 0, result.stderr);
  const today = new Date(Date.now() + hours * 3600_000).toISOString().slice(0, 10);
  assert.equal(
    readFileSync(file, "utf8"),
    LOG.replace(
      "| - | bbb222 | review-spec | 02 | - | - | running | 2026-11-10 | 15 min |\n",
      "| - | bbb222 | review-spec | 02 | - | - | running | 2026-11-10 | 15 min |\n" +
        `| 02 | ccc333 | implementer | 03 | desk-retro-03 | .worktrees\\x | running | ${today} | 60 min |\n`,
    ),
  );
});

test("add-agent refuses an id the table already holds", () => {
  const file = logFile();
  const before = readFileSync(file);
  assert.notEqual(run(file, "add-agent", "aaa111", "fixer", "01", "b", "w", "40 min").status, 0);
  assert.deepEqual(readFileSync(file), before);
});

test("add-merge appends a row to an empty Merges table and escapes pipes", () => {
  const file = logFile();
  const result = run(file, "add-merge", "06", "desk-retro-06", "merge", "abc1234", "pass | 57 checked");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(file, "utf8"),
    LOG.replace(
      "| Ticket | Branch | Kind | Sha | Suite |\n|---|---|---|---|---|\n",
      "| Ticket | Branch | Kind | Sha | Suite |\n|---|---|---|---|---|\n" +
        "| 06 | desk-retro-06 | merge | abc1234 | pass \\| 57 checked |\n",
    ),
  );
});

test("set-state keeps an escaped pipe in the row it changes", () => {
  const text = LOG.replace("| aaa111 | explorer | all |", "| aaa111 | explorer | a \\| b |");
  const file = logFile(text);
  assert.equal(run(file, "set-state", "aaa111", "done").status, 0);
  assert.equal(
    readFileSync(file, "utf8"),
    text.replace("| aaa111 | explorer | a \\| b | - | - | running |", "| aaa111 | explorer | a \\| b | - | - | done |"),
  );
});

test("a CRLF file keeps its CRLF line endings", () => {
  const crlf = LOG.replace(/\n/g, "\r\n");
  const file = logFile(crlf);
  assert.equal(run(file, "set-state", "aaa111", "done").status, 0);
  assert.equal(
    readFileSync(file, "utf8"),
    crlf.replace("| aaa111 | explorer | all | - | - | running |", "| aaa111 | explorer | all | - | - | done |"),
  );
});

test("a wrong argument count exits 2 and leaves the file unchanged", () => {
  const file = logFile();
  const before = readFileSync(file);
  assert.equal(run(file, "set-state", "aaa111").status, 2);
  assert.equal(run(file, "no-such-command").status, 2);
  assert.deepEqual(readFileSync(file), before);
});

test("set-state on a row with trailing whitespace changes only the State cell", () => {
  const text = LOG.replace("| 25 min |", "| 25 min |   ");
  const file = logFile(text);
  assert.equal(run(file, "set-state", "aaa111", "done").status, 0);
  assert.equal(
    readFileSync(file, "utf8"),
    LOG.replace(
      "| aaa111 | explorer | all | - | - | running | 2026-11-10 | 25 min |",
      "| aaa111 | explorer | all | - | - | done | 2026-11-10 | 25 min |",
    ),
  );
});

test("a missing log file exits 1 with a one-line error", () => {
  const file = join(mkdtempSync(join(tmpdir(), "run-log-")), "absent.md");
  const result = run(file, "set-state", "aaa111", "done");
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim().split("\n").length, 1, result.stderr);
  assert.match(result.stderr, /absent\.md/);
});

test("the commands find columns by header name, not position", () => {
  const text = LOG.replace(
    "| Seq | Agent id | Role | Ticket | Branch | Worktree | State | Started | Stuck after |",
    "| Agent id | Seq | Role | Ticket | Branch | Worktree | Started | State | Stuck after |",
  ).replace(
    "| 01 | aaa111 | explorer | all | - | - | running | 2026-11-10 |",
    "| aaa111 | 01 | explorer | all | - | - | 2026-11-10 | running |",
  );
  const file = logFile(text);
  assert.equal(run(file, "set-state", "aaa111", "done").status, 0);
  assert.equal(run(file, "add-agent", "ccc333", "implementer", "03", "b", "w", "60 min").status, 0);
  const lines = readFileSync(file, "utf8").split("\n");
  assert.ok(lines.includes("| aaa111 | 01 | explorer | all | - | - | 2026-11-10 | done | 25 min |"), lines.join("\n"));
  assert.ok(
    lines.some((line) => /^\| ccc333 \| 02 \| implementer \| 03 \| b \| w \| \d{4}-\d\d-\d\d \| running \| 60 min \|$/.test(line)),
    lines.join("\n"),
  );
});

test("a table without a column the command needs exits 1 and leaves the file unchanged", () => {
  const text = LOG.replace("| Seq | Agent id |", "| Seq | Id |");
  const file = logFile(text);
  const result = run(file, "set-state", "aaa111", "done");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Agent id/);
  assert.equal(readFileSync(file, "utf8"), text);
});
