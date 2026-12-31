import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { closeSync, mkdtempSync, openSync, readFileSync, writeFileSync } from "node:fs";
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

| Ticket | Branch | Kind | Sha | Suite | Minutes |
|---|---|---|---|---|---|

## Rules cited

| Rule | Tickets |
|---|---|
| CODING_STANDARDS.md: no default exports | 02 |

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
  assert.equal(run(file, "add-merge", "03", "b", "fast-forward", "abc1234", "pass", "4.5").status, 1);
  assert.equal(run(file, "cite", "rule", "03").status, 1);
  assert.equal(run(file, "rules").status, 1);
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

test("add-agent writes the plugin's commit where the table has a column for it, and leaves it out of an older table", () => {
  const older = logFile();
  assert.equal(run(older, "add-agent", "box:j", "fixer", "04", "b", "w", "+2h", "abc1234").status, 0);
  assert.doesNotMatch(readFileSync(older, "utf8"), /abc1234/);
  const newer = logFile(LOG.replace("| Stuck after |\n|", "| Stuck after | Plugin |\n|---|"));
  assert.equal(run(newer, "add-agent", "box:j", "fixer", "04", "b", "w", "+2h", "abc1234").status, 0);
  assert.match(readFileSync(newer, "utf8"), /\| \+2h \| abc1234 \|$/m);
});

test("agent prints the row of an agent by its id, or by the job name after its machine", () => {
  const file = logFile();
  assert.equal(run(file, "add-agent", "box:03-impl", "implementer", "03", "b", "BOX:w", "+3h").status, 0);
  for (const name of ["box:03-impl", "03-impl"]) {
    const { "Agent id": id, State: state, Worktree: worktree } = JSON.parse(run(file, "agent", name).stdout);
    assert.deepEqual([id, state, worktree], ["box:03-impl", "running", "BOX:w"]);
  }
  assert.equal(run(file, "agent", "impl").status, 1);
  assert.equal(run(file, "add-agent", "other:03-impl", "implementer", "03", "b", "OTHER:w", "+3h").status, 0);
  assert.equal(run(file, "set-state", "other:03-impl", "not sent").status, 0);
  assert.equal(JSON.parse(run(file, "agent", "03-impl").stdout)["Agent id"], "box:03-impl");
});

test("add-agent refuses an id the table already holds", () => {
  const file = logFile();
  const before = readFileSync(file);
  assert.notEqual(run(file, "add-agent", "aaa111", "fixer", "01", "b", "w", "40 min").status, 0);
  assert.deepEqual(readFileSync(file), before);
});

test("keeps the row of every agent that commands add at the same time", async () => {
  const file = logFile(LOG.replace("- No remote.\n", "- No remote.\n".repeat(100_000)));
  const ids = Array.from({ length: 60 }, (_, i) => `job-${i}`);
  for (let next = 0; next < ids.length; next += 6) {
    const ends = await Promise.all(
      ids.slice(next, next + 6).map(async (id) => {
        const child = spawn(process.execPath, [script, file, "add-agent", id, "implementer", "03", "b", "w", "60 min"], { stdio: "ignore" });
        return (await once(child, "close"))[0];
      }),
    );
    assert.deepEqual(ends, [0, 0, 0, 0, 0, 0]);
  }
  const rows = readFileSync(file, "utf8").match(/^\| \d+ \| job-\d+ /gm);
  assert.deepEqual(rows.map((row) => row.split(" ")[1]), ids.map((_, i) => String(i + 2).padStart(2, "0")));
  assert.deepEqual(rows.map((row) => row.split(" ")[3]).sort(), [...ids].sort());
});

test("a command waits while another program holds the log open", { skip: process.platform !== "win32" && "only Windows refuses to replace an open file" }, async () => {
  const file = logFile();
  const open = openSync(file, "r");
  const child = spawn(process.execPath, [script, file, "set-state", "aaa111", "done"], { stdio: "ignore" });
  const ended = once(child, "close");
  await new Promise((resolve) => setTimeout(resolve, 700));
  closeSync(open);
  assert.equal((await ended)[0], 0);
  assert.match(readFileSync(file, "utf8"), /aaa111 .* done /);
});

test("add-merge appends a row to an empty Merges table and escapes pipes", () => {
  const file = logFile();
  const result = run(file, "add-merge", "06", "desk-retro-06", "merge", "abc1234", "pass | 57 checked", "12.5");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(file, "utf8"),
    LOG.replace(
      "| Ticket | Branch | Kind | Sha | Suite | Minutes |\n|---|---|---|---|---|---|\n",
      "| Ticket | Branch | Kind | Sha | Suite | Minutes |\n|---|---|---|---|---|---|\n" +
        "| 06 | desk-retro-06 | merge | abc1234 | pass \\| 57 checked | 12.5 |\n",
    ),
  );
});

test("add-merge on a Merges table without a Minutes column drops the minutes", () => {
  const text = LOG.replace("| Suite | Minutes |\n|---|---|---|---|---|---|", "| Suite |\n|---|---|---|---|---|");
  const file = logFile(text);
  assert.equal(run(file, "add-merge", "06", "b", "fast-forward", "abc1234", "pass", "3").status, 0);
  assert.ok(readFileSync(file, "utf8").includes("| 06 | b | fast-forward | abc1234 | pass |\n"));
});

test("cite adds a new rule with its ticket and prints 1", () => {
  const file = logFile();
  const result = run(file, "cite", "AGENTS.md: tests use the driver", "04");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "1");
  assert.equal(
    readFileSync(file, "utf8"),
    LOG.replace(
      "| CODING_STANDARDS.md: no default exports | 02 |\n",
      "| CODING_STANDARDS.md: no default exports | 02 |\n| AGENTS.md: tests use the driver | 04 |\n",
    ),
  );
});

test("cite on a known rule adds the ticket and prints the new count", () => {
  const file = logFile();
  const result = run(file, "cite", "CODING_STANDARDS.md: no default exports", "05");
  assert.equal(result.stdout.trim(), "2");
  assert.ok(readFileSync(file, "utf8").includes("| CODING_STANDARDS.md: no default exports | 02, 05 |\n"));
});

test("cite counts a ticket once, however often its review cites the rule", () => {
  const file = logFile();
  const before = readFileSync(file);
  const result = run(file, "cite", "CODING_STANDARDS.md: no default exports", "02");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "1");
  assert.deepEqual(readFileSync(file), before);
});

test("rules prints each cited rule with its tickets, and none for an empty table", () => {
  const file = logFile();
  run(file, "cite", "CODING_STANDARDS.md: no default exports", "05");
  assert.equal(run(file, "rules").stdout.trim(), "- CODING_STANDARDS.md: no default exports (tickets 02, 05)");
  const empty = logFile(LOG.replace("| CODING_STANDARDS.md: no default exports | 02 |\n", ""));
  assert.equal(run(empty, "rules").stdout.trim(), "none");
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
