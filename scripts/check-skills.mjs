#!/usr/bin/env node
// Checks the plugin's skills and agents. Usage: node scripts/check-skills.mjs [dir ...]
// With no arguments it checks every folder under skills/ and every file under agents/.
// Exit code 1 when any check fails.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, basename, relative } from "node:path";

const root = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");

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
  [/agents\/openai\.yaml/, "Codex metadata"],
];

const failures = [];
const fail = (file, line, msg) => failures.push(`${relative(root, file)}${line ? ":" + line : ""}  ${msg}`);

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

function checkText(file) {
  const text = readFileSync(file, "utf8");
  let inFence = false;
  text.split(/\r?\n/).forEach((l, i) => {
    if (/^\s*```/.test(l)) inFence = !inFence;
    if (l.includes("check-skills: allow")) return;
    for (const [re, msg] of STALE) if (re.test(l)) fail(file, i + 1, `${msg}: ${l.trim().slice(0, 90)}`);
    if (inFence) return;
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

function checkSkill(dir) {
  const skill = join(dir, "SKILL.md");
  if (!existsSync(skill)) return fail(dir, 0, "no SKILL.md");
  const fm = frontmatter(readFileSync(skill, "utf8"));
  if (!fm) return fail(skill, 1, "no frontmatter");
  if (fm.name !== basename(dir)) fail(skill, 1, `name "${fm.name}" differs from folder "${basename(dir)}"`);
  if (!fm.description) fail(skill, 1, "no description");
  for (const f of walk(dir)) if (f.endsWith(".md")) checkText(f);
}

function checkAgent(file) {
  const fm = frontmatter(checkText(file));
  if (!fm?.name || !fm?.description) fail(file, 1, "agent needs name and description");
  if (fm?.model && !["opus", "sonnet", "inherit"].includes(fm.model)) fail(file, 1, `model "${fm.model}"`);
}

const args = process.argv.slice(2);
const targets = args.length
  ? args.map((a) => resolve(a))
  : [
      ...readdirSync(join(root, "skills")).map((n) => join(root, "skills", n)),
      ...(existsSync(join(root, "agents")) ? readdirSync(join(root, "agents")).map((n) => join(root, "agents", n)) : []),
    ];
for (const t of targets) statSync(t).isDirectory() ? checkSkill(t) : checkAgent(t);

console.log(failures.length ? failures.join("\n") : `ok: ${targets.length} checked`);
process.exit(failures.length ? 1 : 0);
