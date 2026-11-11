import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../check-skills.mjs", import.meta.url));
const fixture = (path) => fileURLToPath(new URL(`fixtures/${path}`, import.meta.url));

const CASES = [
  { case: "pmatt-mode whose first step does not load pmatt-rules", args: [fixture("no-load/pmatt-mode")], expect: /first step must load pmatt-rules/ },
  { case: "pmatt-mode whose first step loads pmatt-rules", args: [fixture("loads/pmatt-mode")], expect: null },
  { case: "a skill holding a rule sentence that belongs only in pmatt-rules", args: [fixture("rule-copy/implement")], expect: /only in pmatt-rules: Always pause/ },
  { case: "plugin.json with no version", args: [fixture("no-version/plugin.json")], expect: /plugin\.json needs a version/ },
  { case: "a plugin root with no pmatt-rules skill", args: ["--root", fixture("missing-rules")], expect: /missing skills\/pmatt-rules\/SKILL\.md/ },
];

for (const c of CASES) {
  test(c.case, () => {
    const r = spawnSync(process.execPath, [script, ...c.args], { encoding: "utf8" });
    if (c.expect) {
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stdout, c.expect);
    } else {
      assert.equal(r.status, 0, r.stdout);
    }
  });
}
