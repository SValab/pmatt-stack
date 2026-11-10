// Adds and updates rows in the Agents and Merges tables of an implement-spec run log.
// Usage: node run-log.mjs <run-log.md> add-agent|set-state|add-merge <args>
// Exits non-zero, leaving the file unchanged, when the table is missing, set-state names an unknown agent id, or add-agent names a known one.
import { readFileSync, renameSync, writeFileSync } from "node:fs";

const cell = (text) => text.replace(/\|/g, "\\|");
const toLine = (cells) => `| ${cells.map(cell).join(" | ")} |`;
const cellsOf = (line) => line.slice(2, -2).split(/(?<!\\) \| /).map((text) => text.replace(/\\\|/g, "|"));

// Each command names its table and returns the table's new rows, or an error string.
const commands = {
  "add-agent": {
    args: ["agent-id", "role", "ticket", "branch", "worktree", "stuck-after"],
    section: "Agents",
    apply: (rows, [id, role, ticket, branch, worktree, stuckAfter]) => {
      if (rows.some((row) => row[1] === id)) return `Agent ${id} is already in the Agents table.`;
      const seq = Math.max(0, ...rows.map((row) => Number(row[0]) || 0)) + 1;
      const today = new Date().toISOString().slice(0, 10);
      return [...rows, [String(seq).padStart(2, "0"), id, role, ticket, branch, worktree, "running", today, stuckAfter]];
    },
  },
  "set-state": {
    args: ["agent-id", "state"],
    section: "Agents",
    apply: (rows, [id, state]) => {
      if (!rows.some((row) => row[1] === id)) return `No agent ${id} in the Agents table.`;
      return rows.map((row) => (row[1] === id ? row.with(6, state) : row));
    },
  },
  "add-merge": {
    args: ["ticket", "branch", "kind", "sha", "suite"],
    section: "Merges",
    apply: (rows, args) => [...rows, args],
  },
};

const usage = Object.entries(commands)
  .map(([name, { args }]) => `  node run-log.mjs <run-log.md> ${name} ${args.map((a) => `<${a}>`).join(" ")}`)
  .join("\n");
const [file, name, ...args] = process.argv.slice(2);
const command = commands[name];
if (!file || !command || args.length !== command.args.length) {
  console.error(`Usage:\n${usage}`);
  process.exit(2);
}

const text = readFileSync(file, "utf8");
const eol = text.includes("\r\n") ? "\r\n" : "\n";
const lines = text.split(eol);
const heading = lines.indexOf(`## ${command.section}`);
const header = lines.findIndex((line, i) => i > heading && line.startsWith("|"));
const nextHeading = lines.findIndex((line, i) => i > heading && line.startsWith("## "));
if (heading === -1 || header === -1 || (nextHeading !== -1 && header > nextHeading)) {
  console.error(`No ${command.section} table in ${file}; nothing changed.`);
  process.exit(1);
}
const first = header + 2;
let end = first;
while (end < lines.length && lines[end].startsWith("|")) end++;

// Rows the command keeps keep their original text.
const original = new Map(lines.slice(first, end).map((line) => [cellsOf(line), line]));
const rows = command.apply([...original.keys()], args);
if (typeof rows === "string") {
  console.error(`${rows} Nothing changed in ${file}.`);
  process.exit(1);
}
lines.splice(first, end - first, ...rows.map((row) => original.get(row) ?? toLine(row)));
writeFileSync(`${file}.tmp`, lines.join(eol));
renameSync(`${file}.tmp`, file);
