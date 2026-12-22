import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../tick.mjs", import.meta.url));

const TICKET = `# 05: Sections list

**Status:** ready-for-agent

- [ ] Each row shows progress. Fails when: a row lacks "N of M confirmed".
- [ ] Counts still add up. Fails when: \`npm test\` fails.
- [x] Search updates in place.

## Comments

2026-12-01. Earlier note.
`;

const folder = () => mkdtempSync(join(tmpdir(), "tick-"));
const write = (dir, name, text) => {
  const file = join(dir, name);
  writeFileSync(file, text);
  return file;
};
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};

test("ticks each criterion the last report's Done list copies, and appends every report's Comments", () => {
  const dir = folder();
  const ticket = write(dir, "05-sections.md", TICKET);
  const implementer = write(dir, "02-implementer.md", "Result: done\n\n## Done\n\n- Counts still add up. Fails when: `npm test` fails.\n\n## Comments\n\nBuilt the list.\n");
  const fixer = write(
    dir,
    "04-fixer.md",
    "Result: done\n\n## Done\n\n- Each row shows progress. Fails when:\n  a row lacks \"N of M confirmed\".\n- Search updates in place.\n\n## Comments\n\n- Fixed the blank answer.\n",
  );
  const result = run(ticket, implementer, fixer);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(ticket, "utf8"),
    TICKET.replace("- [ ] Each row", "- [x] Each row").replace(
      "2026-12-01. Earlier note.\n",
      `2026-12-01. Earlier note.\n\n${today()}. 02-implementer: Built the list.\n\n${today()}. 04-fixer:\n\n- Fixed the blank answer.\n`,
    ),
  );
  assert.match(result.stdout, /ticked 1 of 2 done, appended 2 comment/);
});

test("a Done item may keep the criterion's checkbox, or copy only the part before Fails when", () => {
  const dir = folder();
  const ticket = write(dir, "05.md", TICKET);
  const report = write(dir, "r.md", "## Done\n\n- [ ] Each row shows progress.\n- [x] Counts still add up. Fails when: `npm test` fails.\n");
  const result = run(ticket, report);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(ticket, "utf8"), TICKET.replace("- [ ] Each row", "- [x] Each row").replace("- [ ] Counts", "- [x] Counts"));
});

test("a numbered Done list ticks its criteria, and indented sub-points are not Done items", () => {
  const dir = folder();
  const ticket = write(dir, "05.md", TICKET);
  const report = write(
    dir,
    "r.md",
    "## Done\n\n1. Each row shows progress. Fails when:\n   a row lacks \"N of M confirmed\".\n   - Also proven at the API,\n     with a second row.\n2. Counts still add up.\n   * Also proven in the app.\n",
  );
  const result = run(ticket, report);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(ticket, "utf8"), TICKET.replace("- [ ] Each row", "- [x] Each row").replace("- [ ] Counts", "- [x] Counts"));
});

test("a Done item that copies no criterion word for word exits 1 and is listed, and the rest is still ticked and appended", () => {
  const dir = folder();
  const ticket = write(dir, "05.md", TICKET);
  const report = write(dir, "r.md", "## Done\n\n- Each row shows its progress.\n- Counts still add up. Fails when: `npm test` fails.\n\n## Comments\n\nx\n");
  const result = run(ticket, report);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Each row shows its progress\./);
  assert.doesNotMatch(result.stderr, /Counts still add up/);
  assert.match(result.stdout, /ticked 1 of 2 done, appended 1 comment/);
  assert.equal(
    readFileSync(ticket, "utf8"),
    TICKET.replace("- [ ] Counts", "- [x] Counts").replace("Earlier note.\n", `Earlier note.\n\n${today()}. r: x\n`),
  );
});

test("a ticket with no Comments heading gets one at the end", () => {
  const dir = folder();
  const text = TICKET.replace("\n## Comments\n\n2026-12-01. Earlier note.\n", "");
  const ticket = write(dir, "05.md", text);
  const report = write(dir, "r.md", "## Done\n\nnone\n\n## Comments\n\nBlocked on the port.\n");
  assert.equal(run(ticket, report).status, 0);
  assert.equal(readFileSync(ticket, "utf8"), `${text}\n## Comments\n\n${today()}. r: Blocked on the port.\n`);
});

test("notes go at the end of the Comments section when another section follows it", () => {
  const dir = folder();
  const text = TICKET.replace("2026-12-01. Earlier note.\n", "2026-12-01. Earlier note.\n\n## Answer\n\nYes.\n");
  const ticket = write(dir, "05.md", text);
  const report = write(dir, "r.md", "## Comments\n\nNew note.\n");
  assert.equal(run(ticket, report).status, 0);
  assert.equal(readFileSync(ticket, "utf8"), text.replace("Earlier note.\n", `Earlier note.\n\n${today()}. r: New note.\n`));
});

test("a CRLF ticket keeps its CRLF line endings", () => {
  const dir = folder();
  const crlf = TICKET.replace(/\n/g, "\r\n");
  const ticket = write(dir, "05.md", crlf);
  const report = write(dir, "r.md", "## Done\r\n\r\n- Counts still add up. Fails when: `npm test` fails.\r\n");
  assert.equal(run(ticket, report).status, 0);
  assert.equal(readFileSync(ticket, "utf8"), crlf.replace("- [ ] Counts", "- [x] Counts"));
});

test("a missing report exits 1, and no arguments exit 2", () => {
  const dir = folder();
  const ticket = write(dir, "05.md", TICKET);
  assert.equal(run(ticket, join(dir, "absent.md")).status, 1);
  assert.equal(run(ticket).status, 2);
  assert.equal(readFileSync(ticket, "utf8"), TICKET);
});
