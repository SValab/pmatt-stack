#!/usr/bin/env node
// Checks the plugin's skills, agents, and plugin.json.
// Usage: node scripts/check-skills.mjs [--root <plugin dir>] [--tables <module>] [skill dir | agent file | plugin.json ...]
// --tables names a module. Each MUST_LOAD, MUST_LOAD_AGENTS, or CODE_SPAWNS export it has replaces the table of that name below.
// With no targets it checks every folder under skills/, every file under agents/, plugin.json, and that each file in REQUIRED exists.
// Exit code 1 when any check fails.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, basename, relative } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const rootAt = args.indexOf("--root");
const root = rootAt >= 0
  ? resolve(args.splice(rootAt, 2)[1])
  : resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const tablesAt = args.indexOf("--tables");
const tables = tablesAt >= 0 ? await import(pathToFileURL(resolve(args.splice(tablesAt, 2)[1]))) : {};

// Names left over from Cursor, pstack, or the Matt plugin. A line that must keep one ends with
// <!-- check-skills: allow -->.
const STALE = [
  [/`Task`|\bTask tool\b|\bTask call/, "Cursor Task tool: use the Agent tool"],
  [/\bAskQuestion\b/, "Cursor AskQuestion: use AskUserQuestion"],
  [/(^|[\s`(])\/loop\b/, "/loop: use a background Bash run or Monitor"],
  [/cloud agent|environment: "cloud"|readonly: (true|false)/i, "Cursor subagent field"],
  [/cursor-team-kit|\bdeslop\b|control-ui|control-cli/, "cursor-team-kit skill"],
  [/\bunslop\b|technical-writing/, "pstack writing skill: use writing-files"],
  [/poteto-(mode|help|agent)|setup-pstack|\/pstack:|setup-matt-pocock-skills|ask-matt|mattpocock-skills:/, "old skill name"],
  [/\bprinciple-[a-z]/, "principle skill: use the principles skill"],
  [/\bgrok\b|\bhaiku\b/i, "model name: use opus or sonnet"],
  [/~\/\.cursor|\.cursor\/|\.mdc\b|\bBugbot\b|Cursor/, "Cursor path or feature"],
];

// STALE rows checked only in agent files.
const AGENT_STALE = [
  [/\.claude[\\/]plugins/i, "plugin-cache search: load pmatt-rules with the Skill tool"],
];

const LOAD = /Skill tool with `?(pmatt-stack:)?pmatt-rules`?/;
const RULES_DIR = /[\\/]pmatt-rules[\\/]/;

// Each file's first step must load pmatt-rules. Key: skill folder name; value: files in that folder.
const MUST_LOAD = tables.MUST_LOAD ?? {
  architect: ["SKILL.md"],
  arena: ["SKILL.md"],
  "code-review": ["SKILL.md"],
  "consolidate-tests": ["SKILL.md"],
  "create-verification-skill": ["SKILL.md"],
  "diagnosing-bugs": ["SKILL.md"],
  "grilling": ["SKILL.md"],
  "how": ["SKILL.md"],
  "idea-refine": ["SKILL.md"],
  "implement": ["SKILL.md"],
  "improve-codebase-architecture": ["SKILL.md"],
  interrogate: ["SKILL.md"],
  "maintain-verification-skill": ["SKILL.md"],
  retro: ["SKILL.md"],
  "implement-spec": ["SKILL.md"],
  "implement-tickets-sequentially": ["SKILL.md", "ticket.md"],
  "pmatt-mode": ["SKILL.md"],
  "pr": ["SKILL.md"],
  "research": ["SKILL.md"],
  "to-spec": ["SKILL.md"],
  "to-tickets": ["SKILL.md"],
  "test-performance": ["SKILL.md"],
  "triage": ["SKILL.md"],
  "wayfinder": ["SKILL.md"],
  "why": ["SKILL.md"],
};
// Agent file names (without .md) whose first step must load pmatt-rules.
const MUST_LOAD_AGENTS = tables.MUST_LOAD_AGENTS ?? [
  "pmatt-agent",
  "pmatt-worker",
];

// Checked only when no targets are given, relative to the root.
const REQUIRED = [
  ".claude-plugin/plugin.json",
  "agents/pmatt-worker.md",
  "skills/pmatt-rules/SKILL.md",
  "skills/pmatt-rules/codex.md",
  "skills/writing-files/SKILL.md",
];

// Sentences that may appear only under skills/pmatt-rules/. [regex, rule name].
const RULE_ONLY = [
  [/\*\*Always pause\*\* for irreversible/, "Always pause"],
  [/\*\*Headless runs\.\*\*/, "headless rule"],
  [/\*\*No is an acceptable answer\.\*\*/, "No is an acceptable answer"],
  [/\*\*A skill breaks mid-task\*\*:/, "skill-breaks row"],
  [/Keep a comment only for a non-obvious/, "comments rule"],
  [/Name the data shape first/, "data-shape row"],
  [/choose its organizing structure per the `model-in-data` principle/i, "data-shape copy"],
  [/Never claim a pass without a run on the real surface/, "verify-<app> row"],
  [/no-comments\*\*, then one subtraction pass/, "before-commit row"],
  [/The citation contract:/, "citation contract"],
  [/A file where you wrote fewer than five lines of prose gets no pass/, "writing-files row"],
  [/Your first message on a task restates it/, "restate rule"],
  [/\*\*Just do it\.\*\*/, "Just do it"],
  [/\*\*Session overrides\.\*\*/, "Session overrides"],
  [/\*\*Nontrivial change, architecture decision, or "are we sure\?"\*\*/, "how row"],
  [/Classify it first, per the `never-block-on-the-human` principle/i, "classify row"],
  [/\*\*Parallel design or code candidates\*\*/, "fan-out row"],
  [/\*\*Contested design\*\*:/, "interrogate row"],
  [/Even when no PR opens, first rebase/i, "feature-map row"],
  [/Code committed that a `formal-\*` skill's coverage record names/, "formal-* row"],
];

// Code-writing spawns: { skill folder: { file: [regexes that find each spawn's paragraph or list item] } }.
// That block must name pmatt-stack:pmatt-agent and no other subagent type.
const CODE_SPAWNS = tables.CODE_SPAWNS ?? {
  arena: { "SKILL.md": [/Spawn all N runners/] },
  "consolidate-tests": { "SKILL.md": [/spawn one subagent per folder/] },
  "implement-spec": { "SKILL.md": [/\*\*implementer subagent\*\*/, /\*\*fixer subagent\*\*/, /\*\*merger subagent\*\*/, /Create the verification skill when the app first starts/] },
  "implement-tickets-sequentially": { "SKILL.md": [/Spawn one subagent/] },
  interrogate: { "SKILL.md": [/Spawn each adversary/] },
};

const CLAUDE_TERMS = /Skill tool|[Ss]ub-?agent|Agent tool|AskUserQuestion|Monitor tool|\.claude\/|claude -p|background Bash|`\/clear|`\/compact|\/pmatt-stack:|\b(?:opus|sonnet)\b/;
const CODEX_POINTER = /On Codex, read \[[^\]]*\]\([^)]*codex\.md\)/;
// Codex ignores disable-model-invocation and reads this policy instead.
const CODEX_USER_ONLY = /^policy:\r?\n  allow_implicit_invocation: false$/m;

// A Skill tool call names a plugin skill as pmatt-stack:<name>. These find each quoted name the call passes.
const SKILL_CALL = /Skill tool(?: (?:with|for|twice, for|three times, for|on))?((?:[ ,]*(?:and |or )?["`][a-z0-9:-]+["`])+)/g;
const QUOTED = /(["`])([a-z0-9:-]+)\1/g;
const pluginSkills = new Set(existsSync(join(root, "skills")) ? readdirSync(join(root, "skills")) : []);

const failures = [];
const fail =(file, line, msg) => failures.push(`${relative(root, file)}${line ? ":" + line : ""}  ${msg}`);

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fm = {};
  for (const l of m[1].split(/\r?\n/)) {
    const kv = l.match(/^([a-z-]+):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return fm;
}

function checkText(file, stale = STALE) {
  const text = readFileSync(file, "utf8");
  let inFence = false;
  text.split(/\r?\n/).forEach((l, i) => {
    if (/^\s*```/.test(l)) inFence = !inFence;
    if (l.includes("check-skills: allow")) return;
    for (const [re, msg] of stale) if (re.test(l)) fail(file, i + 1, `${msg}: ${l.trim().slice(0, 90)}`);
    if (!RULES_DIR.test(file))
      for (const [re, name] of RULE_ONLY) if (re.test(l)) fail(file, i + 1, `only in pmatt-rules: ${name}: ${l.trim().slice(0, 90)}`);
    if (inFence) return;
    for (const call of l.matchAll(SKILL_CALL))
      for (const [, , name] of call[1].matchAll(QUOTED))
        if (pluginSkills.has(name)) fail(file, i + 1, `bare skill name: use \`pmatt-stack:${name}\`: ${l.trim().slice(0, 90)}`);
    for (const m of l.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1].split("#")[0];
      if (!target || /^[a-z]+:/i.test(target)) continue;
      if (!existsSync(resolve(dirname(file), decodeURI(target)))) fail(file, i + 1, `broken link: ${m[1]}`);
    }
  });
  return text;
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === "node_modules" || n === "test" ? [] : walk(p)) : [p];
  });
}

function firstStep(file) {
  const body = readFileSync(file, "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---/, "");
  return body.split(/\r?\n/).find((l) => l.trim() && !l.startsWith("#")) ?? "";
}

function checkFirstStep(file) {
  if (!existsSync(file)) return fail(file, 0, "missing, and its first step must load pmatt-rules");
  const step = firstStep(file);
  if (!LOAD.test(step)) fail(file, 0, `first step must load pmatt-rules: ${step.trim().slice(0, 90)}`);
}

function checkCodex(dir, skill, fm, texts) {
  const policy = join(dir, "agents", "openai.yaml");
  const hidden = existsSync(policy) && CODEX_USER_ONLY.test(readFileSync(policy, "utf8"));
  const userInvoked = fm["disable-model-invocation"] === "true";
  if (userInvoked && !hidden) fail(skill, 1, "user-invoked skill needs agents/openai.yaml with allow_implicit_invocation: false under policy:");
  if (!userInvoked && hidden) fail(policy, 0, "hides a model-invoked skill from Codex");
  const step = firstStep(skill);
  if (texts.some((t) => CLAUDE_TERMS.test(t)) && !LOAD.test(step) && !CODEX_POINTER.test(step))
    fail(skill, 0, "uses Claude Code terms: the first step must load pmatt-rules or say to read pmatt-rules/codex.md on Codex");
}

function checkSpawns(dir) {
  for (const [name, anchors] of Object.entries(CODE_SPAWNS[basename(dir)] ?? {})) {
    const file = join(dir, name);
    const blocks = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n(?=[ \t]*(?:\r?\n|[-*] |\d+\. ))/) : [];
    for (const re of anchors) {
      const block = blocks.find((b) => re.test(b));
      if (!block) fail(file, 0, `code-writing spawn not found: ${re}`);
      else if (
        !block.includes("pmatt-stack:pmatt-agent") ||
        /general-purpose|\bExplore\b/.test(block) ||
        [...block.matchAll(/subagent_type:\s*"?([\w:.-]+)/g)].some((m) => m[1] !== "pmatt-stack:pmatt-agent")
      )
        fail(file, 0, `code-writing spawn must be typed pmatt-stack:pmatt-agent: ${re}`);
    }
  }
}

function checkPlugin(file) {
  if (typeof JSON.parse(readFileSync(file, "utf8")).version !== "string") fail(file, 0, "plugin.json needs a version");
}

function checkSkill(dir) {
  const skill = join(dir, "SKILL.md");
  if (!existsSync(skill)) return fail(dir, 0, "no SKILL.md");
  const fm = frontmatter(readFileSync(skill, "utf8"));
  if (!fm) return fail(skill, 1, "no frontmatter");
  if (fm.name !== basename(dir)) fail(skill, 1, `name "${fm.name}" differs from folder "${basename(dir)}"`);
  if (!fm.description) fail(skill, 1, "no description");
  checkCodex(dir, skill, fm, walk(dir).filter((f) => f.endsWith(".md")).map((f) => checkText(f)));
  for (const f of MUST_LOAD[basename(dir)] ?? []) checkFirstStep(join(dir, f));
  checkSpawns(dir);
}

function checkAgent(file) {
  const fm = frontmatter(checkText(file, [...STALE, ...AGENT_STALE]));
  if (!fm?.name || !fm?.description) fail(file, 1, "agent needs name and description");
  if (fm?.model && !["opus", "sonnet", "inherit"].includes(fm.model)) fail(file, 1, `model "${fm.model}"`);
  if (MUST_LOAD_AGENTS.includes(basename(file, ".md"))) checkFirstStep(file);
}

const plugin = join(root, ".claude-plugin", "plugin.json");
const targets = args.length
  ? args.map((a) => resolve(a))
  : [
      ...readdirSync(join(root, "skills")).map((n) => join(root, "skills", n)),
      ...(existsSync(join(root, "agents")) ? readdirSync(join(root, "agents")).map((n) => join(root, "agents", n)) : []),
      ...(existsSync(plugin) ? [plugin] : []),
    ];
if (!args.length) for (const r of REQUIRED) if (!existsSync(join(root, r))) failures.push(`missing ${r}`);
for (const t of targets)
  if (statSync(t).isDirectory()) checkSkill(t);
  else if (basename(t) === "plugin.json") checkPlugin(t);
  else checkAgent(t);

console.log(failures.length ? failures.join("\n") : `ok: ${targets.length} checked`);
process.exit(failures.length ? 1 : 0);
