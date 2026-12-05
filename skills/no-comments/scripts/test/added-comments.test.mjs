import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../added-comments.mjs", import.meta.url));

const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
};

const write = (root, files = {}) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
};

const repo = (stages) => {
  const root = mkdtempSync(join(tmpdir(), "added-comments-"));
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "t@example.com");
  git(root, "config", "user.name", "t");
  write(root, { "seed.txt": "seed\n", ...stages.base });
  git(root, "add", "-A");
  git(root, "commit", "-qm", "base");
  write(root, stages.committed);
  git(root, "add", "-A");
  git(root, "commit", "-qm", "change", "--allow-empty");
  write(root, stages.uncommitted);
  write(root, stages.untracked);
  return root;
};

const run = (root, base) => spawnSync(process.execPath, [script, base], { cwd: root, encoding: "utf8" });

const CASES = [
  {
    case: "a change that adds no comment",
    base: { "a.js": "const a = 1;\n" },
    committed: { "a.js": "const a = 2;\n" },
    expect: [],
  },
  {
    case: "a line comment added in a committed JavaScript change",
    base: { "a.js": "const a = 1;\n" },
    committed: { "a.js": "const a = 1;\n// why\nconst b = 2; // trailing\n" },
    expect: ["a.js:2: // why", "a.js:3: const b = 2; // trailing"],
  },
  {
    case: "a comment marker inside a string or a regex literal",
    base: { "a.ts": "\n" },
    committed: { "a.ts": "\nconst u = \"http://x\";\nconst v = 'a // b';\nconst r = /^b\\//;\n" },
    expect: [],
  },
  {
    case: "a comment added in an uncommitted edit",
    base: { "a.py": "x = 1\n" },
    uncommitted: { "a.py": "x = 1\n# why\n" },
    expect: ["a.py:2: # why"],
  },
  {
    case: "a comment in an untracked file, skipping the shebang",
    untracked: { "new.sh": "#!/bin/sh\necho hi # greet\n" },
    expect: ["new.sh:2: echo hi # greet"],
  },
  {
    case: "Markdown and plain text",
    untracked: { "README.md": "# Title\n<!-- note -->\n", "notes.txt": "# heading\n" },
    expect: [],
  },
  {
    case: "every line of a multi-line block comment",
    base: { "a.c": "int a;\n" },
    committed: { "a.c": "int a;\n/* one\n   two */\nint b;\n" },
    expect: ["a.c:2: /* one", "a.c:3: two */"],
  },
  {
    case: "a VB comment, but not an apostrophe inside a string",
    untracked: { "m.bas": "x = \"don't\"\n' why\ny = 1 ' trailing\nREM old style\n" },
    expect: ["m.bas:2: ' why", "m.bas:3: y = 1 ' trailing", "m.bas:4: REM old style"],
  },
  {
    case: "an HTML comment",
    untracked: { "p.html": "<p>a</p>\n<!-- why -->\n" },
    expect: ["p.html:2: <!-- why -->"],
  },
  {
    case: "a SQL comment, but not a marker inside a string",
    untracked: { "q.sql": "select 1; -- why\nselect '--';\n" },
    expect: ["q.sql:1: select 1; -- why"],
  },
  {
    case: "a file type with no known comment syntax",
    untracked: { "data.json": "{\"a\": \"# not\"}\n" },
    expect: [],
  },
  {
    case: "a line added above a comment the base already held",
    base: { "a.js": "// kept\nconst a = 1;\n" },
    committed: { "a.js": "const z = 0;\n// kept\nconst a = 1;\n" },
    expect: [],
  },
];

const dirOf = (i) => `c${i}`;
const prefixed = (files = {}, i) => Object.fromEntries(Object.entries(files).map(([p, t]) => [`${dirOf(i)}/${p}`, t]));
const stage = (key) => Object.assign({}, ...CASES.map((c, i) => prefixed(c[key], i)));

const shared = repo({ base: stage("base"), committed: stage("committed"), uncommitted: stage("uncommitted"), untracked: stage("untracked") });
const sharedRun = run(shared, "main~1");

test("the shared run succeeds", () => {
  assert.equal(sharedRun.status, 0, sharedRun.stderr);
});

CASES.forEach((c, i) => {
  test(c.case, () => {
    const lines = sharedRun.stdout.split("\n").filter((l) => l.startsWith(`${dirOf(i)}/`));
    assert.deepEqual(lines, c.expect.map((l) => `${dirOf(i)}/${l}`));
  });
});

test("prints nothing at all when no comment was added", () => {
  const root = repo({ base: { "a.js": "1;\n" }, committed: { "a.js": "2;\n" } });
  const r = run(root, "main~1");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "");
});

test("a base that does not resolve fails with a message", () => {
  const r = run(shared, "no-such-ref");
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /no-such-ref/);
});

test("no base argument prints the usage line", () => {
  const r = spawnSync(process.execPath, [script], { encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Usage: .*added-comments\.mjs <base>/);
});
