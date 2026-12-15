import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../check-skills.mjs", import.meta.url));
const fixture = (path) => fileURLToPath(new URL(`fixtures/${path}`, import.meta.url));
const tables = ["--tables", fixture("tables.mjs")];

const CASES = [
  { case: "pmatt-mode whose first step does not load pmatt-rules", args: [fixture("no-load/pmatt-mode")], expect: /first step must load pmatt-rules/ },
  { case: "pmatt-mode whose first step loads pmatt-rules", args: [fixture("loads/pmatt-mode")], expect: null },
  { case: "code-review whose first step does not load pmatt-rules", args: [fixture("no-load/code-review")], expect: /first step must load pmatt-rules/ },
  { case: "diagnosing-bugs whose first step does not load pmatt-rules", args: [fixture("no-load/diagnosing-bugs")], expect: /first step must load pmatt-rules/ },
  { case: "pr whose first step does not load pmatt-rules", args: [fixture("no-load/pr")], expect: /first step must load pmatt-rules/ },
  { case: "triage whose first step does not load pmatt-rules", args: [fixture("no-load/triage")], expect: /first step must load pmatt-rules/ },
  { case: "grilling whose first step does not load pmatt-rules", args: [fixture("no-load/grilling")], expect: /first step must load pmatt-rules/ },
  { case: "how whose first step does not load pmatt-rules", args: [fixture("no-load/how")], expect: /first step must load pmatt-rules/ },
  { case: "research whose first step does not load pmatt-rules", args: [fixture("no-load/research")], expect: /first step must load pmatt-rules/ },
  { case: "to-spec whose first step does not load pmatt-rules", args: [fixture("no-load/to-spec")], expect: /first step must load pmatt-rules/ },
  { case: "to-tickets whose first step does not load pmatt-rules", args: [fixture("no-load/to-tickets")], expect: /first step must load pmatt-rules/ },
  { case: "wayfinder whose first step does not load pmatt-rules", args: [fixture("no-load/wayfinder")], expect: /first step must load pmatt-rules/ },
  { case: "why whose first step does not load pmatt-rules", args: [fixture("no-load/why")], expect: /first step must load pmatt-rules/ },
  { case: "grilling holding a copy of the classify row", args: [fixture("rule-copy/grilling")], expect: /only in pmatt-rules: classify row/ },
  { case: "a skill holding a rule sentence that belongs only in pmatt-rules", args: [fixture("rule-copy/implement")], expect: /only in pmatt-rules: Always pause/ },
  { case: "plugin.json with no version", args: [fixture("no-version/plugin.json")], expect: /plugin\.json needs a version/ },
  { case: "a plugin root with no pmatt-rules skill", args: ["--root", fixture("missing-rules")], expect: /missing skills\/pmatt-rules\/SKILL\.md/ },
  { case: "a code-writing spawn typed pmatt-stack:pmatt-agent", args: [...tables, fixture("spawn-typed/spawner")], expect: null },
  { case: "a code-writing spawn typed general-purpose", args: [...tables, fixture("spawn-general/spawner")], expect: /code-writing spawn must be typed pmatt-stack:pmatt-agent/ },
  { case: "a code-writing spawn with no type", args: [...tables, fixture("spawn-untyped/spawner")], expect: /code-writing spawn must be typed pmatt-stack:pmatt-agent/ },
  { case: "a code-writing spawn that also names another type", args: [...tables, fixture("spawn-other/spawner")], expect: /code-writing spawn must be typed pmatt-stack:pmatt-agent/ },
  { case: "a listed code-writing spawn that is not in its file", args: [...tables, fixture("spawn-missing/spawner")], expect: /code-writing spawn not found/ },
  { case: "a listed agent whose first step loads pmatt-rules", args: [...tables, fixture("agent-loads/worker.md")], expect: null },
  { case: "a listed agent whose first step does not load pmatt-rules", args: [...tables, fixture("agent-no-load/worker.md")], expect: /first step must load pmatt-rules/ },
  { case: "a listed file with no frontmatter whose first step loads pmatt-rules", args: [...tables, fixture("playbook-loads/flow")], expect: null },
  { case: "a listed file with no frontmatter whose first step does not load pmatt-rules", args: [...tables, fixture("playbook-no-load/flow")], expect: /playbook\.md.*first step must load pmatt-rules/ },
  { case: "an agent that searches the plugin cache", args: [fixture("plugin-cache/searcher.md")], expect: /plugin-cache search/ },
  ...["glob", "look-in", "userprofile", "path-first", "period"].map((form) => (
    { case: `an agent that names the plugin cache (${form})`, args: [fixture(`plugin-cache-forms/${form}.md`)], expect: /plugin-cache search/ }
  )),
  { case: "a skill that names the plugin cache", args: [fixture("plugin-cache-skill/retro")], expect: null },
  { case: "a plugin root with no pmatt-worker agent", args: ["--root", fixture("missing-worker")], expect: /missing agents\/pmatt-worker\.md/ },
  { case: "a plugin root with no writing-files skill", args: ["--root", fixture("missing-writing-files")], expect: /missing skills\/writing-files\/SKILL\.md/ },
  { case: "a pmatt-worker whose first step does not load pmatt-rules", args: [fixture("worker-no-load/pmatt-worker.md")], expect: /first step must load pmatt-rules/ },
  { case: "arena whose first step does not load pmatt-rules", args: [fixture("no-load/arena")], expect: /first step must load pmatt-rules/ },
  { case: "arena whose runners are general-purpose", args: [fixture("spawn-general/arena")], expect: /code-writing spawn must be typed pmatt-stack:pmatt-agent/ },
  { case: "arena whose runners have no type", args: [fixture("spawn-untyped/arena")], expect: /code-writing spawn must be typed pmatt-stack:pmatt-agent/ },
  { case: "implement whose first step does not load pmatt-rules", args: [fixture("no-load/implement")], expect: /first step must load pmatt-rules/ },
  { case: "implement-spec whose first step does not load pmatt-rules", args: [fixture("no-load/implement-spec")], expect: /first step must load pmatt-rules/ },
  { case: "implement-tickets-sequentially whose ticket.md does not load pmatt-rules", args: [fixture("no-load/implement-tickets-sequentially")], expect: /ticket\.md.*first step must load pmatt-rules/ },
  { case: "ticket.md that keeps the data-shape copy", args: [fixture("rule-copy/implement-tickets-sequentially")], expect: /only in pmatt-rules: data-shape copy/ },
  { case: "implement-spec whose implementer spawn has no type", args: [fixture("spawn-untyped/implement-spec")], expect: /must be typed pmatt-stack:pmatt-agent: .*implementer/ },
  { case: "implement-spec whose implementer spawn is general-purpose", args: [fixture("spawn-general/implement-spec")], expect: /must be typed pmatt-stack:pmatt-agent: .*implementer/ },
  { case: "a Skill tool call that names a plugin skill without its plugin", args: [fixture("bare-name/grill-me")], expect: /bare skill name: use `pmatt-stack:grilling`/ },
  { case: "Skill tool calls that qualify plugin skills and leave other skills bare", args: [fixture("qualified-name/grill-me")], expect: null },
  { case: "implement-tickets-sequentially whose ticket spawn is general-purpose", args: [fixture("spawn-general/implement-tickets-sequentially")], expect: /must be typed pmatt-stack:pmatt-agent: \/Spawn one subagent\// },
  { case: "a skill that uses a Claude Code term and points a Codex reader to codex.md first", args: [fixture("codex/pointer")], expect: null },
  { case: "a skill that uses a Claude Code term with no Codex pointer", args: [fixture("codex/no-pointer")], expect: /uses Claude Code terms/ },
  { case: "a skill whose Codex pointer comes after its first step", args: [fixture("codex/late-pointer")], expect: /uses Claude Code terms/ },
  { case: "a skill whose reference file uses a Claude Code term", args: [fixture("codex/term-in-reference")], expect: /uses Claude Code terms/ },
  { case: "a skill with no Claude Code term and no Codex pointer", args: [fixture("codex/no-terms")], expect: null },
  { case: "a user-invoked skill that Codex hides from its model", args: [fixture("codex/user-hidden")], expect: null },
  { case: "a user-invoked skill that Codex lists for its model", args: [fixture("codex/user-listed")], expect: /user-invoked skill needs agents\/openai\.yaml/ },
  { case: "a model-invoked skill that Codex hides", args: [fixture("codex/model-hidden")], expect: /hides a model-invoked skill from Codex/ },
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
