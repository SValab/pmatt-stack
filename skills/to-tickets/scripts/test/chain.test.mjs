import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../chain.mjs", import.meta.url));
const run = (t, tickets, ...args) => {
  const dir = mkdtempSync(join(tmpdir(), "chain-"));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const [name, text] of Object.entries(tickets)) writeFileSync(join(dir, name), text);
  return spawnSync(process.execPath, [script, dir, ...args], { encoding: "utf8" });
};
const ticket = (blockedBy) => `# Title\n\n**Blocked by:** ${blockedBy}\n\n**Batch:** 2 of 4\n`;
const DIAMOND = {
  "01-a.md": ticket("None (can start immediately)"),
  "02-b.md": ticket("01 (Release 7, 8 or 9 lines)"),
  "03-c.md": ticket("01 (A), 02 (B)"),
  "04-d.md": ticket("01"),
  "05-e.md": ticket("None"),
};

test("prints the longest chain and the most tickets that run at once", (t) => {
  const { stdout, stderr, status } = run(t, DIAMOND);
  assert.equal(status, 0);
  assert.equal(stderr, "");
  assert.match(stdout, /5 tickets\. Longest chain: 3: 01 > 02 > 03/);
  assert.match(stdout, /at most 1\.7 tickets/);
});

test("orders the ready tickets by the chain behind them, and lists those a built ticket opens", (t) => {
  assert.match(run(t, DIAMOND, "--building", "05").stdout, /Ready:\n  01: 2 deep behind it\nReady once the ticket under it is built:\n  none/);
  assert.match(run(t, DIAMOND, "--done", "01", "--building", "02").stdout, /Ready:\n  04: 0 deep behind it\n  05: 0 deep behind it\nReady once the ticket under it is built:\n  03: 0 deep behind it, on top of 02/);
});

test("lists the first tickets when nothing has started", (t) => {
  assert.match(run(t, DIAMOND, "--done", "", "--building", "").stdout, /^Ready:\n  01: 2 deep behind it\n  05: 0 deep behind it\n/);
});

test("reads an edge file, where a blank means no blockers", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "chain-"));
  t.after(() => rmSync(dir, { recursive: true }));
  writeFileSync(join(dir, "edges.txt"), "01:\n02: 01\n03: none\n");
  const { stdout, stderr } = spawnSync(process.execPath, [script, join(dir, "edges.txt")], { encoding: "utf8" });
  assert.equal(stderr, "");
  assert.match(stdout, /3 tickets\. Longest chain: 2: 01 > 02/);
});

test("reads a Blocked by section, and says when it holds no ticket number", (t) => {
  const { stdout, stderr } = run(t, { "1-a.md": "## Blocked by\n\n- None\n", "2-b.md": "## Blocked by\n\n- #1\n\n## Needs\n\n- 9\n", "3-c.md": ticket("the check of batch 2") });
  assert.match(stdout, /Longest chain: 2: 1 > 2/);
  assert.match(stderr, /^3: no ticket number read from "the check of batch 2"/);
});

test("refuses a blocker that does not exist, and tickets that block each other", (t) => {
  const missing = run(t, { "01-a.md": ticket("07") });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /01 is blocked by 07, which does not exist/);
  const loop = run(t, { "01-a.md": ticket("02"), "02-b.md": ticket("01") });
  assert.equal(loop.status, 1);
  assert.match(loop.stderr, /01 > 02 > 01/);
});
