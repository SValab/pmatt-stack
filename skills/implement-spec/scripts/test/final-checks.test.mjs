import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const pathOf = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url)).replaceAll("\\", "/");
const root = mkdtempSync(join(tmpdir(), "final-checks-"));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const repo = (files = {}) => {
  const dir = mkdtempSync(join(root, "repo-"));
  for (const [name, text] of Object.entries({ "code.mjs": "export const limit = 10;\n", ".gitignore": "*.log\n", ...files })) writeFileSync(join(dir, name), text);
  for (const args of [["init", "-q"], ["add", "."], ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "first"]]) spawnSync("git", args, { cwd: dir });
  return dir;
};
const finalChecks = (cwd, ...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [pathOf("final-checks.mjs"), ...args], { cwd, encoding: "utf8", env: { ...process.env, TEMP: root, TMP: root, TMPDIR: root } });
  return { status, stdout, stderr };
};

test("every check that passes gets one line, and the exit code is 0", () => {
  const { status, stdout } = finalChecks(repo(), "static=true && echo 'a \"quoted\" word'", "wide=true");
  assert.equal(status, 0, stdout);
  assert.match(stdout, /^checks on [0-9a-f]{10}\npass: static, \d+ s\npass: wide, \d+ s\n$/);
});

test("a check that fails shows its failures and not its other output, the other checks still end, and the exit code is 1", () => {
  const { status, stdout } = finalChecks(repo(), "wide=echo passing; echo ' FAIL  price.test.ts > ten items'; exit 1", "static=sleep 1");
  assert.equal(status, 1);
  assert.match(stdout, /failed: wide, \d+ s, all output in .*wide\.log\n  FAIL  price\.test\.ts > ten items\n/);
  assert.match(stdout, /pass: static/);
  assert.doesNotMatch(stdout, /passing/);
});

test("a check that fails without a known mark shows its last lines", () => {
  const { stdout } = finalChecks(repo(), "static=echo nothing to see; exit 7");
  assert.match(stdout, /failed: static.*\n  nothing to see\n/);
});

test("the checks run at the same time", () => {
  const dir = repo();
  const waitFor = (mine, other) => `touch ${mine}.log; for i in $(seq 100); do [ -e ${other}.log ] && exit 0; sleep 0.1; done; exit 1`;
  const { status, stdout } = finalChecks(dir, `one=${waitFor("one", "two")}`, `two=${waitFor("two", "one")}`);
  assert.equal(status, 0, stdout);
});

test("a check over the time limit is stopped and fails", () => {
  const { status, stdout } = finalChecks(repo(), "--timeout", "0.02", "wide=sleep 60");
  assert.equal(status, 1);
  assert.match(stdout, /^timed out: wide/m);
});

test("a tree that changes while the checks run makes them count for nothing", () => {
  const { status, stdout } = finalChecks(repo(), "static=echo '// late' >> code.mjs");
  assert.equal(status, 1);
  assert.match(stdout, /do not count/);
});

test("breaks that need the working tree run after the other checks, so no other check sees a break", () => {
  const dir = repo({
    "check.mjs": 'import { limit } from "./code.mjs";\nif (limit !== 10) { console.error("not ok - limit"); process.exit(1); }\n',
    "breaks.json": JSON.stringify([{ name: "another limit", file: "code.mjs", find: "10", replace: "11", expect: "not ok - limit" }]),
  });
  const watch = "for i in $(seq 20); do node check.mjs || exit 1; sleep 0.1; done; touch watched.log";
  const breaks = `node ${pathOf("try-breaks.mjs")} breaks.json -- bash -c 'node check.mjs'`;
  const { status, stdout } = finalChecks(dir, `watch=${watch}`, `breaks=${breaks}`);
  assert.equal(status, 0, stdout);
  assert.match(stdout, /pass: breaks/);
  assert.match(readFileSync(join(dir, "code.mjs"), "utf8"), /10/);
});

test("a call without a named command, or with a name twice, is refused with the usage", () => {
  for (const args of [[], ["pnpm check"], ["static=true", "static=true"], ["--timeout", "x", "static=true"]]) {
    const { status, stderr } = finalChecks(root, ...args);
    assert.equal(status, 2);
    assert.match(stderr, /^usage:/);
  }
});
