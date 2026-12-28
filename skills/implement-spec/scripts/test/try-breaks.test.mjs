import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { laneCount } from "../lanes.mjs";

const script = fileURLToPath(new URL("../try-breaks.mjs", import.meta.url));
const gate = fileURLToPath(new URL("../heavy-gate.mjs", import.meta.url));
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
const argsFor = (dir, breaks, { timeout = "1", flags = [], command = ["node", "check.mjs"] } = {}) => {
  const list = join(dir, "breaks.json");
  writeFileSync(list, JSON.stringify(breaks));
  return [script, list, ...(timeout ? ["--timeout", timeout] : []), ...flags, "--", ...command];
};
const twoLanes = ["--tests-share-nothing", "--lanes", "2"];
const env = { ...process.env, TEMP: root, TMP: root, TMPDIR: root, TRY_BREAKS_RUN_MEMORY_MB: "1" };
const tryBreaks = (dir, breaks, options) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, argsFor(dir, breaks, options), {
    cwd: dir,
    encoding: "utf8",
    env: { ...env, ...options?.env },
  });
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

test("each break runs its own code when the tests keep compiled code by size and whole second, as Python does", async (t) => {
  for (const [name, flags] of [["in the working tree", []], ["in lanes", twoLanes]]) {
    await t.test(name, () => {
      const dir = worktree();
      writeFileSync(join(dir, ".gitignore"), "compiled.json\n");
      writeFileSync(
        join(dir, "check-compiled.mjs"),
        `import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
const { size, mtimeMs } = statSync("price.mjs");
const key = size + " " + Math.floor(mtimeMs / 1000);
const kept = existsSync("compiled.json") ? JSON.parse(readFileSync("compiled.json", "utf8")) : {};
const code = kept.key === key ? kept.code : readFileSync("price.mjs", "utf8");
writeFileSync("compiled.json", JSON.stringify({ key, code }));
if (code.includes("n * 2")) process.exit(0);
console.error("doubles over ten: runs " + /n \\* \\d/.exec(code)[0]);
process.exit(1);
`,
      );
      const breaks = ["3", "4", "5", "6"].map((factor) => breakOf({ name: factor, replace: `n * ${factor}` }));
      const { output } = tryAndCheckRestored(dir, breaks, { flags, command: ["node", "check-compiled.mjs"] });
      const expected = ["3", "4", "5", "6"].map((factor) => `caught: ${factor}\n  doubles over ten: runs n * ${factor}\n`).join("");
      assert.equal(output.slice(0, expected.length), expected);
      const { status } = spawnSync(process.execPath, ["check-compiled.mjs"], { cwd: dir });
      assert.equal(status, 0);
    });
  }
});

test("a call or a break list with a missing part is refused with the usage", async (t) => {
  for (const [name, breaks, options] of [
    ["no break", [], {}],
    ["a break with no expected failure text", [breakOf({ expect: undefined })], {}],
    ["a break with no replacement", [breakOf({ replace: undefined })], {}],
    ["no test command", [breakOf()], { command: [] }],
    ["a time limit that is not a number", [breakOf()], { timeout: "soon" }],
    ["lanes for tests that may share something", [breakOf()], { flags: ["--lanes", "2"] }],
    ["a prepare command for no lanes", [breakOf()], { flags: ["--prepare", "node install.mjs"] }],
  ]) {
    await t.test(name, () => {
      const { status, output } = tryAndCheckRestored(worktree(), breaks, options);
      assert.match(output, /^usage: node try-breaks\.mjs/m);
      assert.equal(status, 2);
    });
  }
});

const MEET = `import { appendFileSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
if (!readFileSync("price.mjs", "utf8").includes("n * 3")) process.exit(0);
const { MEET, MEET_MS } = process.env;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
appendFileSync(MEET + ".folders", process.cwd() + "\\n");
writeFileSync(MEET + "/" + process.pid, "");
let met = false;
for (const deadline = Date.now() + Number(MEET_MS); !met && Date.now() < deadline; await wait(20)) met = readdirSync(MEET).length === 2;
if (met) await wait(500);
rmSync(MEET + "/" + process.pid);
console.error(met ? "two breaks met" : "ran alone");
process.exit(1);
`;
const tryMeeting = (expect, { flags, env }) => {
  const dir = worktree();
  writeFileSync(join(dir, "meet.mjs"), MEET);
  const meeting = mkdtempSync(join(root, "meeting-"));
  const breaks = ["first", "second"].map((name) => breakOf({ name, expect }));
  const command = ["node", "meet.mjs"];
  const result = tryAndCheckRestored(dir, breaks, { flags, command, env: { MEET: meeting, MEET_MS: "10000", ...env } });
  return { ...result, dir, folders: readFileSync(`${meeting}.folders`, "utf8").trim().split("\n") };
};

test("breaks run at the same time in lanes, and none enters the working tree", () => {
  const { dir, status, output, folders } = tryMeeting("two breaks met", { flags: twoLanes });
  assert.match(output, /^caught: first\n +two breaks met\ncaught: second\n +two breaks met$/m);
  assert.equal(status, 0);
  assert.equal(new Set(folders).size, 2);
  assert.ok(!folders.includes(realpathSync.native(dir)));
});

test("the results keep the order of the list when a later break ends first", () => {
  const dir = worktree();
  writeFileSync(
    join(dir, "end-last-first.mjs"),
    `import { existsSync, readFileSync, writeFileSync } from "node:fs";
const price = readFileSync("price.mjs", "utf8");
if (price.includes("n * 4")) writeFileSync(process.env.SECOND_ENDED, "");
for (const deadline = Date.now() + 10000; price.includes("n * 3") && !existsSync(process.env.SECOND_ENDED) && Date.now() < deadline; ) {
  await new Promise((resolve) => setTimeout(resolve, 20));
}
await import("./check.mjs");
`,
  );
  const { status, output } = tryAndCheckRestored(dir, twoBreaks, {
    flags: twoLanes,
    command: ["node", "end-last-first.mjs"],
    env: { SECOND_ENDED: join(mkdtempSync(join(root, "order-")), "ended") },
  });
  assert.match(output, /^caught: first\n +.* got 60\ncaught: second\n +.* got 80$/m);
  assert.equal(status, 0);
});

test("on a machine without memory for two runs, the lanes take turns", () => {
  const { status, output } = tryMeeting("ran alone", { flags: twoLanes, env: { TRY_BREAKS_RUN_MEMORY_MB: "1000000000", MEET_MS: "1500" } });
  assert.match(output, /^caught: first\n +ran alone\ncaught: second\n +ran alone$/m);
  assert.equal(status, 0);
});

test("without --lanes, the machine and the list set the number of lanes", () => {
  const gate = "node C:/plugin/heavy-gate.mjs";
  const roomy = { breakCount: 40, commands: [`${gate} --cores 2 -- npm test`], freeMemoryMb: 64000, runMemoryMb: 2000, cores: 22 };
  for (const [name, change, lanes] of [
    ["the gate's cores divided by those of a run", {}, 11],
    ["room for two runs, which gain nothing over runs in turn", { commands: [`${gate} -- npm test`] }, 1],
    ["an exclusive run", { commands: [`${gate} --exclusive -- npm test`] }, 1],
    ["the command that runs most often at once", { commands: [`${gate} -- npm test`, `${gate} --cores 4 -- npm run e2e`] }, 5],
    ["no gate, so each run may take every core", { commands: ["npm test -- --cores 2"] }, 1],
    ["no gate in front of one of the commands", { commands: [`${gate} --cores 2 -- npm test`, "npm run e2e"] }, 1],
    ["free memory for three runs", { freeMemoryMb: 7900 }, 3],
    ["free memory for no run", { freeMemoryMb: 900 }, 1],
    ["at least two breaks per lane", { breakCount: 9 }, 5],
    ["free memory for two runs", { freeMemoryMb: 5900 }, 1],
    ["breaks for two lanes", { breakCount: 4 }, 1],
  ]) {
    assert.equal(laneCount({ ...roomy, ...change }), lanes, name);
  }
});

const twoBreaks = [breakOf({ name: "first" }), breakOf({ name: "second", replace: "n * 4" })];

const bytesIn = (dir) =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((file) => [relative(dir, file).replaceAll("\\", "/"), readFileSync(file).toString("base64")])
      .filter(([file]) => !/^(\.git|ignored)\//.test(file))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

test("a list with room for lanes goes into lanes only with --tests-share-nothing", () => {
  const breaks = ["3", "4", "5", "6", "7", "8"].map((factor) => breakOf({ name: factor, replace: `n * ${factor}` }));
  const ranInTheTree = [["--tests-share-nothing"], []].map((flags) => {
    const dir = worktree();
    const folders = join(mkdtempSync(join(root, "folders-")), "log");
    writeFileSync(join(dir, "where.mjs"), `import { appendFileSync, realpathSync } from "node:fs";\nappendFileSync(process.env.FOLDERS, realpathSync.native(".") + "\\n");\nawait import("./check.mjs");\n`);
    const command = ["node", gate, "--cores", "1", "--", "node", "where.mjs"];
    assert.equal(tryAndCheckRestored(dir, breaks, { flags, command, env: { FOLDERS: folders, HEAVY_GATE_CORES: "8" } }).status, 0);
    return readFileSync(folders, "utf8").trim().split("\n").map((folder) => folder === realpathSync.native(dir));
  });
  assert.deepEqual(ranInTheTree.map((runs) => [...new Set(runs)]), [[false], [true]]);
});

test("a lane holds the working tree byte for byte, work that no commit holds included, and leaves no trace in the repo", () => {
  const dir = worktree();
  const git = (...args) => {
    const { status, stdout, stderr } = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir, encoding: "utf8" });
    assert.equal(status, 0, stderr);
    return stdout;
  };
  const write = (file, text) => writeFileSync(join(dir, file), text);
  write(".gitattributes", "* text=auto eol=lf\n");
  write(".gitignore", "ignored/\n*.log\n");
  for (const file of ["windows.txt", "deleted.txt", "changed.txt", "tracked.log"]) write(file, `${file}\r\n`);
  write("copy.mjs", `import { cpSync, writeFileSync } from "node:fs";
cpSync(".", process.env.COPIES + "/" + process.pid, { recursive: true });
writeFileSync("litter.txt", "a test wrote this");
await import("./check.mjs");
`);
  git("add", "-f", "-A");
  git("commit", "-q", "-m", "start");
  rmSync(join(dir, "deleted.txt"));
  write("changed.txt", "changed\n");
  write("staged.txt", "staged\n");
  git("add", "staged.txt");
  write("not added \u00e9.txt", "new\n");
  mkdirSync(join(dir, "ignored"));
  write("ignored/output.txt", "left out");

  for (const [run, edit] of [
    ["first run", () => {}],
    [
      "after more edits",
      () => {
        write("changed.txt", "changes\n");
        rmSync(join(dir, "not added \u00e9.txt"));
        rmSync(join(dir, "staged.txt"));
        mkdirSync(join(dir, "staged.txt", "is-now"), { recursive: true });
        write("staged.txt/is-now/a-folder.txt", "deeper\n");
      },
    ],
  ]) {
    edit();
    const copies = mkdtempSync(join(root, "copies-"));
    write("breaks.json", "");
    const state = () => [git("status", "--porcelain", "-uall"), git("worktree", "list"), git("branch", "-a"), git("count-objects")];
    const before = state();
    const { status, output } = tryBreaks(dir, twoBreaks, { flags: twoLanes, command: ["node", "copy.mjs"], env: { COPIES: copies } });
    assert.equal(status, 0, output);
    assert.deepEqual(state(), before, run);
    const [unbroken] = readdirSync(copies)
      .map((pid) => bytesIn(join(copies, pid)))
      .filter((bytes) => bytes["price.mjs"] === Buffer.from(PRICE).toString("base64") && !bytes["litter.txt"]);
    assert.deepEqual(unbroken, bytesIn(dir), run);
    const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: join(copies, readdirSync(copies)[0]), encoding: "utf8" }).stdout;
    assert.equal(head, git("rev-parse", "HEAD"), run);
  }
});

const PACKAGE_CHECK = `import { existsSync } from "node:fs";
if (!existsSync("packages/installed")) {
  console.error("no packages in " + process.cwd());
  process.exit(1);
}
await import("./check.mjs");
`;
const INSTALL = `import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
appendFileSync(process.env.INSTALLS, process.cwd() + "\\n");
mkdirSync("packages", { recursive: true });
writeFileSync("packages/installed", "");
`;
const withPackages = () => {
  const dir = worktree();
  writeFileSync(join(dir, "check-with-packages.mjs"), PACKAGE_CHECK);
  writeFileSync(join(dir, "install.mjs"), INSTALL);
  writeFileSync(join(dir, ".gitignore"), "packages/\n");
  mkdirSync(join(dir, "packages"));
  writeFileSync(join(dir, "packages", "installed"), "");
  const installs = join(mkdtempSync(join(root, "installs-")), "log");
  writeFileSync(installs, "");
  const options = { flags: [...twoLanes, "--prepare", "node install.mjs"], command: ["node", "check-with-packages.mjs"], env: { INSTALLS: installs } };
  return { dir, options, installed: () => readFileSync(installs, "utf8").trim().split("\n").filter(Boolean) };
};

test("the prepare command puts the packages in each lane, and runs again at each call, for an ignored file that changed", () => {
  const { dir, options, installed } = withPackages();
  for (const [run, installsSoFar] of [["first run", 2], ["second run", 4]]) {
    const { status, output } = tryAndCheckRestored(dir, twoBreaks, options);
    assert.match(output, /^caught: first\n[^]*got 60\ncaught: second\n[^]*got 80$/m, run);
    assert.equal(status, 0, run);
    assert.equal(installed().length, installsSoFar, run);
  }
  assert.equal(new Set(installed()).size, 2);
  assert.ok(!installed().includes(realpathSync.native(dir)));
});

test("each lane has a folder name and a number of its own, and its prepare command can copy an ignored file from the working tree", () => {
  const lanesOfTwoRepos = [1, 2].map(() => {
    const dir = worktree();
    writeFileSync(join(dir, ".gitignore"), "local.env\n");
    writeFileSync(join(dir, "local.env"), "");
    writeFileSync(
      join(dir, "copy-ignored.mjs"),
      `import { appendFileSync, copyFileSync } from "node:fs";
import { basename } from "node:path";
const { SEEN, TRY_BREAKS_LANE, TRY_BREAKS_WORKTREE } = process.env;
copyFileSync(TRY_BREAKS_WORKTREE + "/local.env", "local.env");
appendFileSync(SEEN, TRY_BREAKS_LANE + " " + basename(process.cwd()) + "\\n");
`,
    );
    writeFileSync(join(dir, "check-ignored.mjs"), `import { readFileSync } from "node:fs";\nreadFileSync("local.env");\nawait import("./check.mjs");\n`);
    const seen = join(mkdtempSync(join(root, "seen-")), "lanes");
    const options = { flags: [...twoLanes, "--prepare", "node copy-ignored.mjs"], command: ["node", "check-ignored.mjs"], env: { SEEN: seen } };
    const { status, output } = tryAndCheckRestored(dir, twoBreaks, options);
    assert.match(output, /^caught: first\n[^]*^caught: second$/m);
    assert.doesNotMatch(output, /lanes did not work/);
    assert.equal(status, 0);
    return readFileSync(seen, "utf8").trim().split("\n").sort().map((line) => line.split(" "));
  });
  for (const lanes of lanesOfTwoRepos) assert.deepEqual(lanes.map(([number]) => number), ["1", "2"]);
  assert.equal(new Set(lanesOfTwoRepos.flat().map(([, name]) => name)).size, 4);
});

test("new lanes are prepared one after another, and only while there is work for them", () => {
  const dir = worktree();
  const logs = mkdtempSync(join(root, "logs-"));
  writeFileSync(
    join(dir, "count-runs.mjs"),
    `import { appendFileSync } from "node:fs";
appendFileSync(process.env.LOGS + "/runs", ".");
await import("./check.mjs");
`,
  );
  writeFileSync(
    join(dir, "slow-second-install.mjs"),
    `import { appendFileSync, existsSync, readFileSync } from "node:fs";
const { LOGS } = process.env;
const read = (name) => (existsSync(LOGS + "/" + name) ? readFileSync(LOGS + "/" + name, "utf8") : "");
const isSecond = read("installs") !== "";
appendFileSync(LOGS + "/installs", "start ");
const allRuns = 4;
for (const deadline = Date.now() + 15000; isSecond && read("runs").length < allRuns && Date.now() < deadline; ) {
  await new Promise((resolve) => setTimeout(resolve, 20));
}
appendFileSync(LOGS + "/installs", "end ");
`,
  );
  const { status, output } = tryAndCheckRestored(dir, [...twoBreaks, breakOf({ name: "third" })], {
    flags: ["--tests-share-nothing", "--lanes", "3", "--prepare", "node slow-second-install.mjs"],
    command: ["node", "count-runs.mjs"],
    env: { LOGS: logs },
  });
  assert.equal(status, 0, output);
  assert.equal(readFileSync(join(logs, "installs"), "utf8"), "start end start end ");
});

test("once the tests fail in one lane, no other lane is prepared or runs them", () => {
  const dir = worktree();
  const logs = mkdtempSync(join(root, "logs-"));
  writeFileSync(
    join(dir, "prepare.mjs"),
    `import { appendFileSync, existsSync, readFileSync } from "node:fs";
const { LOGS } = process.env;
appendFileSync(LOGS + "/prepares", ".");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
if (readFileSync(LOGS + "/prepares", "utf8") !== ".") {
  for (const deadline = Date.now() + 10000; !existsSync(LOGS + "/runs") && Date.now() < deadline; ) await wait(20);
  await wait(1000);
}
`,
  );
  writeFileSync(join(dir, "red.mjs"), `import { appendFileSync } from "node:fs";\nappendFileSync(process.env.LOGS + "/runs", ".");\nconsole.error("no database");\nprocess.exit(1);\n`);
  const { status, output } = tryAndCheckRestored(dir, [...twoBreaks, breakOf({ name: "third" })], {
    flags: ["--tests-share-nothing", "--lanes", "3", "--prepare", "node prepare.mjs"],
    command: ["node", "red.mjs"],
    env: { LOGS: logs },
  });
  assert.match(output, /^the unbroken run failed, so no break was applied: node red\.mjs\n +no database\n/);
  assert.equal(status, 1);
  const inTheFirstLaneAndTheTree = "..";
  assert.equal(readFileSync(join(logs, "runs"), "utf8"), inTheFirstLaneAndTheTree);
  assert.equal(readFileSync(join(logs, "prepares"), "utf8").length, 2);
});

test("lanes that no call used for a week are deleted, and what their links lead to is kept", () => {
  const dir = worktree();
  const tryInLanes = () => assert.equal(tryAndCheckRestored(dir, twoBreaks, { flags: twoLanes }).status, 0);
  tryInLanes();
  const lanesFolder = join(root, readdirSync(root).find((name) => name.startsWith("pmatt-try-breaks")));
  const kept = mkdtempSync(join(root, "kept-"));
  writeFileSync(join(kept, "package.txt"), "");
  const [unused, used] = [["unused", 8], ["used", 6]].map(([name, daysAgo]) => {
    const pool = join(lanesFolder, name);
    mkdirSync(join(pool, "lane"), { recursive: true });
    symlinkSync(kept, join(pool, "lane", "link"), "junction");
    const time = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
    utimesSync(pool, time, time);
    return pool;
  });
  tryInLanes();
  assert.deepEqual([existsSync(unused), existsSync(join(used, "lane", "link", "package.txt")), existsSync(join(kept, "package.txt"))], [false, true, true]);
  for (const pool of readdirSync(lanesFolder).filter((name) => name !== "used").map((name) => join(lanesFolder, name))) {
    writeFileSync(join(pool, "mark"), "");
    utimesSync(pool, new Date(0), new Date(0));
  }
  tryInLanes();
  assert.deepEqual(readdirSync(lanesFolder).map((name) => existsSync(join(lanesFolder, name, "mark"))).sort(), [false, true]);
});

test("lanes still work after git deleted a file's content that only they still know", () => {
  const dir = worktree();
  const git = (...args) => assert.equal(spawnSync("git", args, { cwd: dir }).status, 0);
  const tryInLanes = () => {
    const { status, output } = tryAndCheckRestored(dir, twoBreaks, { flags: twoLanes });
    assert.doesNotMatch(output, /lanes did not work/);
    assert.equal(status, 0);
  };
  writeFileSync(join(dir, "staged-once.txt"), "staged once");
  git("add", "staged-once.txt");
  tryInLanes();
  git("rm", "-q", "--cached", "staged-once.txt");
  git("gc", "-q", "--prune=now");
  writeFileSync(join(dir, "new.txt"), "");
  tryInLanes();
});

test("a hook that the prepare command turns on does not run while the script fills a lane", () => {
  const dir = worktree();
  mkdirSync(join(dir, "hooks"));
  writeFileSync(join(dir, "hooks", "post-index-change"), '#!/bin/sh\necho ran >> "$HOOK_LOG"\n', { mode: 0o755 });
  const log = join(mkdtempSync(join(root, "hook-")), "log");
  for (const text of ["first call", "second call"]) {
    writeFileSync(join(dir, "note.txt"), text);
    const flags = [...twoLanes, "--prepare", "git config core.hooksPath hooks"];
    assert.equal(tryAndCheckRestored(dir, twoBreaks, { flags, env: { HOOK_LOG: log.replaceAll("\\", "/") } }).status, 0);
  }
  assert.equal(existsSync(log), false);
});

test("no other user of the machine can read the lanes", { skip: process.platform === "win32" }, () => {
  tryAndCheckRestored(worktree(), twoBreaks, { flags: twoLanes });
  const lanesFolder = readdirSync(root).find((name) => name.startsWith("pmatt-try-breaks"));
  assert.equal(lanesFolder, `pmatt-try-breaks-${process.getuid()}`);
  assert.equal(statSync(join(root, lanesFolder)).mode & 0o777, 0o700);
});

test("a call from a folder that the lanes lack tries every break in lanes", () => {
  const dir = worktree();
  writeFileSync(join(dir, ".gitignore"), "output/\n");
  mkdirSync(join(dir, "output"));
  const breaks = twoBreaks.map((aBreak) => ({ ...aBreak, file: "../price.mjs" }));
  const { status, output } = tryBreaks(join(dir, "output"), breaks, { flags: twoLanes, command: ["node", "../check.mjs"] });
  assert.match(output, /^caught: first\n +.* got 60\ncaught: second\n +.* got 80$/m);
  assert.doesNotMatch(output, /lanes did not work/);
  assert.equal(status, 0);
});

test("when lanes cannot run the tests, the breaks run one at a time in the working tree, and the output says why", async (t) => {
  for (const [name, change, reason] of [
    ["the prepare command fails", { flags: [...twoLanes, "--prepare", "node no-such-install.mjs"] }, /no-such-install\.mjs/],
    ["no prepare command", { flags: twoLanes }, /in a lane: node check-with-packages\.mjs\n +no packages in/],
  ]) {
    await t.test(name, () => {
      const { dir, options } = withPackages();
      const { status, output } = tryAndCheckRestored(dir, twoBreaks, { ...options, ...change });
      assert.match(output, /^lanes did not work, so the breaks run one at a time in the working tree: /m);
      assert.match(output, reason);
      assert.match(output, /^caught: first\n[^]*^caught: second$/m);
      assert.equal(status, 0);
    });
  }
  await t.test("a break outside the worktree", () => {
    const dir = worktree();
    const outside = join(root, "outside.mjs");
    writeFileSync(outside, PRICE);
    const { output } = tryAndCheckRestored(dir, [breakOf(), breakOf({ name: "outside", file: "../outside.mjs" })], { flags: twoLanes });
    assert.match(output, /^lanes did not work, .*: \.\.\/outside\.mjs is outside the worktree$/m);
    assert.match(output, /^caught: a break\n[^]*^survived: outside$/m);
    assert.equal(readFileSync(outside, "utf8"), PRICE);
  });
  await t.test("tests that fail in the working tree too stop the script as they do without lanes", () => {
    const dir = worktree();
    writeFileSync(join(dir, "red.mjs"), `console.error("no database");\nprocess.exit(1);\n`);
    const { status, output } = tryAndCheckRestored(dir, twoBreaks, { flags: twoLanes, command: ["node", "red.mjs"] });
    assert.match(output, /^the unbroken run failed, so no break was applied: node red\.mjs\n +no database\n/);
    assert.doesNotMatch(output, /lanes|: (first|second)/);
    assert.equal(status, 1);
  });
});

test("when the unbroken run fails in one lane and passes in another, no verdict from a lane counts", () => {
  const dir = worktree();
  writeFileSync(
    join(dir, "share-a-port.mjs"),
    `import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { SHARED } = process.env;
const isBroken = !readFileSync("price.mjs", "utf8").includes("n * 2");
const claim = () => {
  try {
    return mkdirSync(SHARED + "/claimed") === undefined;
  } catch {
    return false;
  }
};
const collide = (text) => {
  console.error(text + "the port is in use");
  process.exit(1);
};
if (!process.cwd().includes("pmatt-try-breaks")) process.exit(0);
if (isBroken) {
  writeFileSync(SHARED + "/tried", "");
  collide("doubles over ten: ");
}
if (claim()) {
  for (const deadline = Date.now() + 10000; !existsSync(SHARED + "/tried") && Date.now() < deadline; ) await new Promise((resolve) => setTimeout(resolve, 20));
  collide("");
}
`,
  );
  const { status, output } = tryAndCheckRestored(dir, twoBreaks, {
    flags: twoLanes,
    command: ["node", "share-a-port.mjs"],
    env: { SHARED: mkdtempSync(join(root, "shared-")) },
  });
  assert.match(output, /^lanes did not work, .*: the unbroken run failed in a lane: node share-a-port\.mjs\n +the port is in use\nsurvived: first\nsurvived: second$/m);
  assert.doesNotMatch(output, /^caught/m);
  assert.equal(status, 1);
});

test("a lane that a break spoiled is made afresh, so it costs one call the time that lanes save", () => {
  const dir = worktree();
  writeFileSync(join(dir, ".gitignore"), "cache\n");
  writeFileSync(
    join(dir, "keep-a-cache.mjs"),
    `import { existsSync, readFileSync, writeFileSync } from "node:fs";
if (process.cwd().includes("pmatt-try-breaks")) {
  if (readFileSync("price.mjs", "utf8").includes("n * 3")) writeFileSync("cache", "bad");
  else if (existsSync("cache")) throw new Error("the cache is bad");
}
await import("./check.mjs");
`,
  );
  const otherBreaks = [breakOf({ name: "first", replace: "n * 4" }), breakOf({ name: "second", replace: "n * 5" })];
  const lanesFail = [twoBreaks, otherBreaks, otherBreaks].map((breaks) => {
    const { status, output } = tryAndCheckRestored(dir, breaks, { flags: twoLanes, command: ["node", "keep-a-cache.mjs"] });
    assert.match(output, /^caught: first\n[^]*^caught: second$/m);
    assert.equal(status, 0);
    return /lanes did not work.*the unbroken run failed in a lane/.test(output);
  });
  assert.deepEqual(lanesFail, [false, true, false]);
});

test("lanes that all went stale are made afresh together, so they cost one call the time that lanes save", () => {
  const dir = worktree();
  writeFileSync(join(dir, ".gitignore"), "database\n");
  writeFileSync(
    join(dir, "keep-a-database.mjs"),
    `import { existsSync, readFileSync, writeFileSync } from "node:fs";
const schema = readFileSync("schema", "utf8");
if (!existsSync("database")) writeFileSync("database", schema);
if (readFileSync("database", "utf8") !== schema) throw new Error("the database is old");
await import("./check.mjs");
`,
  );
  const lanesFail = ["old", "new", "new"].map((schema) => {
    for (const file of ["schema", "database"]) writeFileSync(join(dir, file), schema);
    const { status, output } = tryAndCheckRestored(dir, twoBreaks, { flags: twoLanes, command: ["node", "keep-a-database.mjs"] });
    assert.equal(status, 0, output);
    return output.includes("lanes did not work");
  });
  assert.deepEqual(lanesFail, [false, true, false]);
});

test("a path into the working tree, in the command or in the environment, leads to the lane, and the output names the tree again", () => {
  const dir = worktree();
  const root = realpathSync.native(dir);
  const seen = `${root}-seen`;
  mkdirSync(seen);
  writeFileSync(
    join(dir, "check-by-path.mjs"),
    `import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { PRICE_FILE, MSYS_FOLDER, SEEN } = process.env;
writeFileSync(SEEN + "/" + process.pid, JSON.stringify([process.argv[1], MSYS_FOLDER]));
const { total } = await import(pathToFileURL(PRICE_FILE));
if (total(20) !== 40) {
  console.error("not ok - " + PRICE_FILE + " got " + total(20));
  process.exit(1);
}
`,
  );
  const msys = (folder) => (process.platform === "win32" ? folder.replace(/^(\w):/, (_, drive) => `/${drive.toLowerCase()}`).replaceAll("\\", "/") : folder);
  const priceFile = join(root, "price.mjs");
  const { status, output } = tryAndCheckRestored(dir, twoBreaks.map((aBreak) => ({ ...aBreak, expect: `not ok - ${priceFile} got` })), {
    flags: twoLanes,
    command: ["node", `${root.replaceAll("\\", "/")}/check-by-path.mjs`],
    env: { PRICE_FILE: priceFile, MSYS_FOLDER: msys(root), SEEN: seen },
  });
  assert.match(output, /^caught: first\n[^]*^caught: second$/m);
  assert.equal(status, 0);
  const runs = readdirSync(seen).map((pid) => JSON.parse(readFileSync(join(seen, pid), "utf8")));
  assert.equal(runs.length, 4);
  for (const [scriptPath, msysFolder] of runs) {
    assert.match(scriptPath, /pmatt-try-breaks/);
    assert.equal(msysFolder, msys(join(scriptPath, "..")));
  }
});

const HOLD = `import { existsSync, readFileSync, writeFileSync } from "node:fs";
if (!readFileSync("price.mjs", "utf8").includes("n * 3")) process.exit(0);
writeFileSync(process.env.HOLDING, String(process.pid));
setInterval(() => existsSync("release") && process.exit(1), 50);
setTimeout(() => {
  writeFileSync(process.env.HOLDING + "-to-the-end", "");
  process.exit(1);
}, 30000);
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
const startHolding = async (dir, { flags = [], command = ["node", "hold.mjs"] } = {}) => {
  writeFileSync(join(dir, "hold.mjs"), HOLD);
  const holding = join(mkdtempSync(join(root, "holding-")), "pid");
  const args = argsFor(dir, twoBreaks, { flags, command });
  const child = spawn(process.execPath, args, { cwd: dir, env: { ...env, HOLDING: holding }, stdio: "ignore" });
  const exited = new Promise((resolve) => child.on("exit", resolve));
  await until(() => existsSync(holding) && readFileSync(holding, "utf8"), "a live break");
  const holderPid = Number(readFileSync(holding, "utf8"));
  return { exited, holderPid, kill: () => child.kill("SIGKILL"), release: () => writeFileSync(join(dir, "release"), "") };
};
const isAlive = (pid) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
const killAndWait = async (run) => {
  run.kill();
  await run.exited;
  await until(() => !isAlive(run.holderPid), "the test command to end with the script");
};
const killedRun = async (options) => {
  const dir = worktree();
  await killAndWait(await startHolding(dir, options));
  return dir;
};

test("the start after a killed run in lanes tries every break on the right code", async () => {
  const dir = await killedRun({ flags: twoLanes, command: ["node", gate, "--cores", "1", "--", "node", "hold.mjs"] });
  const { status, output } = tryAndCheckRestored(dir, twoBreaks, { flags: twoLanes });
  assert.match(output, /^caught: first\n +.* got 60\ncaught: second\n +.* got 80$/m);
  assert.doesNotMatch(output, /lanes did not work|lane was left out/);
  assert.equal(status, 0);
});

test("the start after a run that was killed during prepare makes the half-prepared lanes afresh", async () => {
  const dir = worktree();
  writeFileSync(join(dir, ".gitignore"), "packages\n");
  writeFileSync(
    join(dir, "install.mjs"),
    `import { existsSync, writeFileSync } from "node:fs";
if (existsSync("packages")) throw new Error("ENOTEMPTY");
if (process.env.HOLDING) {
  writeFileSync("packages", "");
  writeFileSync(process.env.HOLDING, String(process.pid));
  setInterval(() => {}, 1000);
}
`,
  );
  const flags = [...twoLanes, "--prepare", "node install.mjs"];
  const lanesWork = () => {
    const { status, output } = tryAndCheckRestored(dir, twoBreaks, { flags });
    assert.equal(status, 0, output);
    assert.doesNotMatch(output, /lanes did not work/);
  };
  lanesWork();
  await killAndWait(await startHolding(dir, { flags }));
  lanesWork();
});

test("the start after a killed run restores the file, says so, and goes on", async () => {
  const dir = await killedRun();
  assert.equal(priceIn(dir), BROKEN);
  const { status, output } = tryAndCheckRestored(dir, [breakOf()]);
  assert.match(output, /^restored .*price\.mjs, which a killed run left with the break "first"$/m);
  assert.match(output, /^caught: a break$/m);
  assert.equal(status, 0);
});

test("a file edited after the kill is left alone and named, until the developer puts it right", async () => {
  const dir = await killedRun();
  const edited = `${BROKEN}// an edit\r\n`;
  writeFileSync(join(dir, "price.mjs"), edited);
  for (const start of ["second", "third"]) {
    const { status, output } = tryBreaks(dir, [breakOf()]);
    assert.match(output, /price\.mjs has changed since the break "first" went in/, start);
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
  assert.equal(priceIn(dir), BROKEN);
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
  const holding = join(dir, "holding");
  const { status, output } = tryAndCheckRestored(dir, [breakOf()], { command: ["node", "parent.mjs"], timeout: "0.1", env: { HOLDING: holding } });
  assert.match(output, /^timed out: a break$/m);
  assert.equal(status, 1);
  const holderPid = Number(readFileSync(holding, "utf8"));
  assert.equal(isAlive(holderPid), false);
  assert.equal(existsSync(`${holding}-to-the-end`), false);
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
