import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../slice.mjs", import.meta.url));

const PRICE_TEST = `import { price } from "./price.mjs";
if (price(10) !== 9) throw new Error("ten items get no discount");
`;
const lines = (count) => Array.from({ length: count }, (_, i) => `export const n${i} = ${i};\n`).join("");

const project = () => {
  const dir = mkdtempSync(join(tmpdir(), "slice-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
  const write = (file, text) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  const slice = (...args) => {
    const run = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8" });
    return { status: run.status, output: run.stdout + run.stderr };
  };
  const red = (behaviour, expect, file = "price.test.mjs") => slice("red", behaviour, "--expect", expect, "--", process.execPath, file);
  git("init", "-q");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("config", "core.autocrlf", "false");
  write("price.mjs", "export const price = (count) => count;\n");
  git("add", "-A");
  git("commit", "-qm", "start");
  return { dir, git, write, slice, red };
};

const started = () => {
  const p = project();
  assert.equal(p.slice("start", "HEAD").status, 0);
  return p;
};

test("records a slice whose test failed for the expected reason and then passed", () => {
  const p = started();
  p.write("price.test.mjs", PRICE_TEST);
  assert.equal(p.red("ten items get a discount", "Error: ten items get no discount").status, 0);
  p.write("price.mjs", "export const price = (count) => (count >= 10 ? count * 0.9 : count);\n");
  assert.equal(p.slice("green").status, 0);
  const { status, output } = p.slice("list");
  assert.equal(status, 0);
  assert.equal(
    output,
    `Started from ${p.git("rev-parse", "HEAD").trim()}
- ten items get a discount
  - Red: Error: ten items get no discount
  - Test files: price.test.mjs
  - Code: 1 line in price.mjs
`,
  );
});

test("refuses a red run that passes, and one that fails for another reason", () => {
  const p = started();
  p.write("price.test.mjs", 'import { price } from "./price.mjs";\nif (price(2) !== 2) throw new Error("wrong");\n');
  const passed = p.red("two items cost two", "wrong");
  assert.equal(passed.status, 1);
  assert.match(passed.output, /passes before its code/);
  p.write("price.test.mjs", 'import { cost } from "./price.mjs";\n');
  const other = p.red("ten items get a discount", "ten items get no discount");
  assert.equal(other.status, 1);
  assert.match(other.output, /failed for another reason/);
  assert.match(other.output, /does not provide an export/);
  assert.match(p.slice("list").output, /No slice is recorded/);
});

test("refuses a red run when more than a stub of code came before the test, committed or not", () => {
  for (const commit of [false, true]) {
    const p = started();
    p.write("server/handlers.mjs", lines(31));
    p.write("price.test.mjs", PRICE_TEST);
    if (commit) {
      p.git("add", "-A");
      p.git("commit", "-qm", "server");
    }
    const { status, output } = p.red("ten items get a discount", "ten items get no discount");
    assert.equal(status, 1);
    assert.match(output, /31 lines of code came before this test/);
    assert.match(output, /server\/handlers\.mjs/);
  }
});

test("lets a stub, other test files, documents and generated JSON come before the test", () => {
  const p = started();
  p.write("stub.mjs", lines(30));
  p.write("testing/fixtures.mjs", lines(80));
  p.write("price-testing.ts", lines(80));
  p.write("README.md", lines(80));
  p.write("openapi.json", lines(80));
  p.write("price.test.mjs", PRICE_TEST);
  assert.equal(p.red("ten items get a discount", "ten items get no discount").status, 0);
});

test("allows one open slice at a time, and a red run may repeat for the same slice", () => {
  const p = started();
  p.write("price.test.mjs", PRICE_TEST);
  p.red("ten items get a discount", "ten items get no discount");
  assert.equal(p.red("ten items get a discount", "ten items get no discount").status, 0);
  const second = p.red("a refund is negative", "ten items get no discount");
  assert.equal(second.status, 1);
  assert.match(second.output, /"ten items get a discount" is still red/);
  assert.equal(p.slice("list").status, 1);
  assert.equal(p.slice("list").output.match(/still red/g).length, 1);
});

test("green fails while the test still fails, and keeps the slice open", () => {
  const p = started();
  p.write("price.test.mjs", PRICE_TEST);
  p.red("ten items get a discount", "ten items get no discount");
  const { status, output } = p.slice("green");
  assert.equal(status, 1);
  assert.match(output, /still fails/);
  assert.match(output, /ten items get no discount/);
  assert.equal(p.slice("list").status, 1);
});

test("a green run after a tidy accepts the tidied code, and the list shows its lines", () => {
  const p = started();
  assert.match(p.slice("green").output, /no slice yet/);
  p.write("price.test.mjs", PRICE_TEST);
  p.red("ten items get a discount", "ten items get no discount");
  p.write("price.mjs", "export const price = (count) => (count >= 10 ? count * 0.9 : count);\n");
  p.slice("green");
  p.write("discount.mjs", lines(40));
  assert.equal(p.slice("green").status, 0);
  p.write("refund.test.mjs", 'throw new Error("no refund");\n');
  assert.equal(p.red("a refund is negative", "no refund", "refund.test.mjs").status, 0);
  p.write("refund.test.mjs", "");
  p.slice("green");
  assert.match(p.slice("list").output, /- Tidied after green: 40 lines in discount\.mjs/);
});

test("lists the five files with the most code, and counts the rest", () => {
  const p = started();
  p.write("price.test.mjs", PRICE_TEST);
  p.red("ten items get a discount", "ten items get no discount");
  for (const size of [1, 2, 3, 4, 5, 6, 7]) p.write(`f${size}.mjs`, lines(size));
  p.write("price.test.mjs", "");
  p.slice("green");
  assert.match(
    p.slice("list").output,
    /- Code: 7 lines in f7\.mjs, 6 lines in f6\.mjs, 5 lines in f5\.mjs, 4 lines in f4\.mjs, 3 lines in f3\.mjs, 3 lines in 2 more files\n/,
  );
});

test("leaves the index and the working tree as they were", () => {
  const p = started();
  p.write("price.test.mjs", PRICE_TEST);
  p.write("staged.mjs", "export {};\n");
  p.git("add", "staged.mjs");
  const before = p.git("status", "--porcelain");
  p.red("ten items get a discount", "ten items get no discount");
  assert.equal(p.git("status", "--porcelain"), before);
});

test("asks for start first, and refuses an unknown commit or a call it cannot read", () => {
  const p = project();
  p.write("price.test.mjs", PRICE_TEST);
  const early = p.red("ten items get a discount", "ten items get no discount");
  assert.equal(early.status, 2);
  assert.match(early.output, /slice\.mjs start/);
  assert.equal(p.slice("start", "no-such-commit").status, 2);
  assert.equal(p.slice("start", "HEAD").status, 0);
  assert.equal(p.slice("red", "no expected text", "--", "node", "x").status, 2);
  assert.equal(p.slice("red", "no command", "--expect", "x").status, 2);
  assert.equal(p.slice("paint").status, 2);
});

test("a second start before the first slice moves the starting point", () => {
  const p = started();
  p.write("merged.mjs", lines(40));
  p.git("add", "-A");
  p.git("commit", "-qm", "merge");
  assert.equal(p.slice("start", "HEAD").status, 0);
  p.write("price.test.mjs", PRICE_TEST);
  assert.equal(p.red("ten items get a discount", "ten items get no discount").status, 0);
});

test("start keeps the slices of a job that was stopped", () => {
  const p = started();
  p.write("price.test.mjs", PRICE_TEST);
  p.red("ten items get a discount", "ten items get no discount");
  const again = p.slice("start", "HEAD");
  assert.equal(again.status, 0);
  assert.match(again.output, /already started/);
  assert.match(p.slice("list").output, /ten items get a discount/);
});
