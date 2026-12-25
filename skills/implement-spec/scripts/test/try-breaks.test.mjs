import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../try-breaks.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "try-breaks-"));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const PRICE = "export const total = (n) => {\r\n  if (n > 10) return n * 2;\r\n  return n;\r\n};\r\n";
const CHECK = `import { total } from "./price.mjs";
console.log("checking prices");
if (total(20) !== 40) {
  console.error("not ok - \\x1b[31mdoubles\\x1b[39m over ten: got " + total(20));
  process.exit(1);
}
`;

const writeSource = (dir) => {
  writeFileSync(join(dir, "price.mjs"), PRICE);
  writeFileSync(join(dir, "check.mjs"), CHECK);
};
const worktree = () => {
  const dir = mkdtempSync(join(root, "worktree-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  writeSource(dir);
  return dir;
};
const breakOf = (fields) => ({ name: "a break", file: "price.mjs", find: "n * 2", replace: "n * 3", expect: "doubles over ten", ...fields });
const argsFor = (dir, breaks, { timeout = "1", command = ["node", "check.mjs"] } = {}) => {
  const list = join(dir, "breaks.json");
  writeFileSync(list, JSON.stringify(breaks));
  return [script, list, ...(timeout ? ["--timeout", timeout] : []), "--", ...command];
};
const tryBreaks = (dir, breaks, options) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, argsFor(dir, breaks, options), { cwd: dir, encoding: "utf8" });
  return { status, output: stdout + stderr };
};

const tryAndCheckRestored = (dir, breaks, options) => {
  const result = tryBreaks(dir, breaks, options);
  assert.deepEqual(readFileSync(join(dir, "price.mjs")), Buffer.from(PRICE));
  return result;
};

test("an unbroken run that does not pass stops the script before any file changes", async (t) => {
  for (const [name, breaks, options, printed] of [
    ["the shared command fails", [breakOf()], { command: ["node", "red.mjs"] }, /^the unbroken run failed, so no break was applied: node red\.mjs\n +no database$/m],
    ["a break's own command fails", [breakOf(), breakOf({ command: "node red.mjs" })], {}, /^the unbroken run failed, so no break was applied: node red\.mjs\n +no database$/m],
    ["the run never ends", [breakOf()], { command: ["node", "hang.mjs"], timeout: "0.02" }, /^the unbroken run timed out, so no break was applied: node hang\.mjs$/m],
  ]) {
    await t.test(name, () => {
      const dir = worktree();
      writeFileSync(join(dir, "red.mjs"), `console.error("no database");\nprocess.exit(1);\n`);
      writeFileSync(join(dir, "hang.mjs"), "setTimeout(() => {}, 60000);\n");
      const { status, output } = tryAndCheckRestored(dir, breaks, options);
      assert.match(output, printed);
      assert.doesNotMatch(output, /: a break$/m);
      assert.equal(status, 1);
    });
  }
});

test("a break whose original cannot be saved is never applied", () => {
  const dir = worktree();
  mkdirSync(join(dir, ".git", "try-breaks", "original"), { recursive: true });
  const { status, output } = tryAndCheckRestored(dir, [breakOf()]);
  assert.match(output, /EISDIR|EPERM|EACCES/);
  assert.equal(status, 1);
});

test("a command that runs no test proves nothing, and the last lines of its output show why", () => {
  const dir = worktree();
  writeFileSync(join(dir, "skip.mjs"), `console.log("5 tests skipped");\n`);
  const { status, output } = tryAndCheckRestored(dir, [breakOf()], { command: ["node", "skip.mjs"] });
  assert.match(output, /^survived: a break$/m);
  assert.match(output, /^no break was caught, so this run proves nothing: the tests may not have run\n +5 tests skipped$/m);
  assert.equal(status, 1);
});

test("a break whose text is missing or repeated is an error, and the next break still runs", async (t) => {
  for (const [name, fields, printed] of [
    ["missing text", { find: "n * 9" }, /^error: a break\n +the text to find is not in price\.mjs$/m],
    ["repeated text", { find: "return" }, /^error: a break\n +the text to find occurs more than once in price\.mjs$/m],
    ["missing file", { file: "gone.mjs" }, /^error: a break\n +there is no file gone\.mjs$/m],
  ]) {
    await t.test(name, () => {
      const { status, output } = tryAndCheckRestored(worktree(), [breakOf(fields), breakOf({ name: "the next" })]);
      assert.match(output, printed);
      assert.doesNotMatch(output, /^(caught|survived): a break$/m);
      assert.match(output, /^caught: the next$/m);
      assert.equal(status, 1);
    });
  }
  await t.test("no break applies", () => {
    const { status, output } = tryAndCheckRestored(worktree(), [breakOf({ find: "n * 9" })]);
    assert.match(output, /^no break was caught, so this run proves nothing: the tests may not have run\n +checking prices$/m);
    assert.equal(status, 1);
  });
});

test("a failure text that the unbroken run also prints is a wrong failure", () => {
  const { status, output } = tryAndCheckRestored(worktree(), [breakOf({ expect: "checking prices" })]);
  assert.match(output, /^wrong failure: a break\n +the unbroken run also prints the expected text$/m);
  assert.equal(status, 1);
});

test("a break runs its own test command, a UTF-16 SQL file included", () => {
  const dir = worktree();
  const sql = Buffer.from("\ufeffSELECT 1\r\nWHERE 1 = 1\r\n", "utf16le");
  writeFileSync(join(dir, "report.sql"), sql);
  writeFileSync(
    join(dir, "check-sql.mjs"),
    `import { readFileSync } from "node:fs";
const text = readFileSync("report.sql", "utf16le").slice(1);
if (text !== "SELECT 1\\r\\nWHERE 1 = 1\\r\\n") {
  console.error("report.sql reads " + JSON.stringify(text));
  process.exit(1);
}
`,
  );
  const sqlBreak = {
    name: "no filter",
    file: "report.sql",
    find: "SELECT 1\nWHERE 1 = 1",
    replace: "SELECT 1\nWHERE 1 = 2",
    expect: String.raw`report.sql reads "SELECT 1\r\nWHERE 1 = 2\r\n"`,
    command: "node check-sql.mjs",
  };
  const { status, output } = tryAndCheckRestored(dir, [breakOf(), sqlBreak]);
  assert.match(output, /^caught: no filter$/m);
  assert.equal(status, 0, output);
  assert.deepEqual(readFileSync(join(dir, "report.sql")), sql);
});

test("a call or a break list with a missing part is refused with the usage", async (t) => {
  for (const [name, breaks, options] of [
    ["no break", [], {}],
    ["a break with no expected failure text", [breakOf({ expect: undefined })], {}],
    ["a break with no replacement", [breakOf({ replace: undefined })], {}],
    ["no test command", [breakOf()], { command: [] }],
    ["a time limit that is not a number", [breakOf()], { timeout: "soon" }],
  ]) {
    await t.test(name, () => {
      const { status, output } = tryAndCheckRestored(worktree(), breaks, options);
      assert.match(output, /^usage: node try-breaks\.mjs/m);
      assert.equal(status, 2);
    });
  }
});

const HOLD = `import { existsSync, readFileSync, writeFileSync } from "node:fs";
if (!readFileSync("price.mjs", "utf8").includes("n * 3")) process.exit(0);
writeFileSync("holding", String(process.pid));
setInterval(() => existsSync("release") && process.exit(1), 50);
setTimeout(() => process.exit(1), 60000);
`;
const BROKEN = PRICE.replace("n * 2", "n * 3");
const priceIn = (dir) => readFileSync(join(dir, "price.mjs"), "utf8");
const until = async (condition, what) => {
  const deadline = Date.now() + 15000;
  while (!condition()) {
    assert.ok(Date.now() < deadline, `timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};
const startHolding = async (dir) => {
  writeFileSync(join(dir, "hold.mjs"), HOLD);
  const child = spawn(process.execPath, argsFor(dir, [breakOf()], { command: ["node", "hold.mjs"] }), { cwd: dir, stdio: "ignore" });
  const exited = new Promise((resolve) => child.on("exit", resolve));
  await until(() => existsSync(join(dir, "holding")), "a live break");
  assert.equal(priceIn(dir), BROKEN);
  return { exited, kill: () => child.kill("SIGKILL"), release: () => writeFileSync(join(dir, "release"), "") };
};
const killedRun = async () => {
  const dir = worktree();
  const run = await startHolding(dir);
  run.kill();
  await run.exited;
  run.release();
  return dir;
};

test("the start after a killed run restores the file, says so, and goes on", async () => {
  const dir = await killedRun();
  assert.equal(priceIn(dir), BROKEN);
  const { status, output } = tryAndCheckRestored(dir, [breakOf()]);
  assert.match(output, /^restored .*price\.mjs, which a killed run left with the break "a break"$/m);
  assert.match(output, /^caught: a break$/m);
  assert.equal(status, 0);
});

test("a file edited after the kill is left alone and named, until the developer puts it right", async () => {
  const dir = await killedRun();
  const edited = `${BROKEN}// an edit\r\n`;
  writeFileSync(join(dir, "price.mjs"), edited);
  for (const start of ["second", "third"]) {
    const { status, output } = tryBreaks(dir, [breakOf()]);
    assert.match(output, /price\.mjs has changed since the break "a break" went in/, start);
    assert.doesNotMatch(output, /^caught/m);
    assert.equal(status, 1);
    assert.equal(priceIn(dir), edited);
  }
  writeFileSync(join(dir, "price.mjs"), PRICE);
  assert.equal(tryAndCheckRestored(dir, [breakOf()]).status, 0);
});

test("a file that the test command itself changes while a break is live is left alone and named", () => {
  const dir = worktree();
  writeFileSync(
    join(dir, "rewrite.mjs"),
    `import { appendFileSync, readFileSync } from "node:fs";
if (readFileSync("price.mjs", "utf8").includes("n * 3")) appendFileSync("price.mjs", "// formatted");
`,
  );
  const { status, output } = tryBreaks(dir, [breakOf()], { command: ["node", "rewrite.mjs"] });
  assert.match(output, /price\.mjs has changed since the break "a break" went in/);
  assert.equal(status, 1);
  assert.equal(priceIn(dir), `${BROKEN}// formatted`);
});

test("while a run is active, a second is refused from any folder in its worktree, and goes ahead in another worktree", async () => {
  const dir = worktree();
  const first = await startHolding(dir);
  try {
    mkdirSync(join(dir, "nested"));
    const { status, output } = tryBreaks(join(dir, "nested"), [breakOf({ file: "../price.mjs" })]);
    assert.match(output, /^another run of try-breaks is active in this worktree$/m);
    assert.equal(status, 1);
    assert.equal(priceIn(dir), BROKEN);
    const linked = join(mkdtempSync(join(root, "linked-")), "tree");
    spawnSync("git", ["worktree", "add", "-q", "--orphan", "-b", "other", linked], { cwd: dir });
    writeSource(linked);
    assert.equal(tryAndCheckRestored(linked, [breakOf()]).status, 0);
    assert.equal(priceIn(dir), BROKEN);
  } finally {
    first.release();
  }
  assert.equal(await first.exited, 1);
  assert.equal(priceIn(dir), PRICE);
});

test("a break that never ends is stopped at the time limit with its child processes", async () => {
  const dir = worktree();
  writeFileSync(join(dir, "hold.mjs"), HOLD);
  writeFileSync(
    join(dir, "parent.mjs"),
    `import { spawn } from "node:child_process";
spawn(process.execPath, ["hold.mjs"], { stdio: "inherit" }).on("exit", (code) => process.exit(code));
`,
  );
  const { status, output } = tryAndCheckRestored(dir, [breakOf()], { command: ["node", "parent.mjs"], timeout: "0.1" });
  assert.match(output, /^timed out: a break$/m);
  assert.equal(status, 1);
  const holderPid = Number(readFileSync(join(dir, "holding"), "utf8"));
  assert.throws(() => process.kill(holderPid, 0), { code: "ESRCH" });
});

test("a folder outside a git worktree is refused", () => {
  const { status, output } = tryBreaks(mkdtempSync(join(root, "plain-")), [breakOf()]);
  assert.match(output, /not a git repository/);
  assert.equal(status, 2);
});

test("a failing run is caught or a wrong failure, by whether it prints the expected text", async (t) => {
  for (const [name, fields, options, status, printed] of [
    ["caught, with the failure line and no time limit given", {}, { timeout: "" }, 0, /^caught: a break\n +not ok - doubles over ten: got 60$/m],
    ["wrong failure on a syntax error", { find: "return n;\n}", replace: "return n;\n" }, {}, 1, /^wrong failure: a break\n[^]*SyntaxError/m],
  ]) {
    await t.test(name, () => {
      const result = tryAndCheckRestored(worktree(), [breakOf(fields)], options);
      assert.match(result.output, printed);
      assert.equal(result.status, status, result.output);
    });
  }
});
