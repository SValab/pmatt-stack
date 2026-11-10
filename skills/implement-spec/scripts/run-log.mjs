// Adds and updates rows in the Agents and Merges tables of an implement-spec run log.
// Usage: node run-log.mjs <run-log.md> add-agent|set-state|add-merge <args>
// Exits non-zero, leaving the file unchanged, when the file, table, or a needed column is missing, set-state names an unknown agent id, or add-agent names a known one.
import { readFileSync, renameSync, writeFileSync } from "node:fs";

class RunLogError extends Error {}

const escapePipes = (text) => text.replace(/\|/g, "\\|");
const toLine = (cells) => `| ${cells.map(escapePipes).join(" | ")} |`;
const cellsOf = (line) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/)
    .map((text) => text.trim().replace(/\\\|/g, "|"));

const localDate = (date = new Date()) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

// A table is its header's column names and its rows of cells.
const column = ({ columns, section }, name) => {
  const index = columns.indexOf(name);
  if (index === -1) throw new RunLogError(`The ${section} table has no ${name} column.`);
  return index;
};
const rowFrom = (table, cellsByColumn) => table.columns.map((name) => cellsByColumn[name] ?? "");
const agentRowIndex = (table, id) => {
  const idColumn = column(table, "Agent id");
  return table.rows.findIndex((row) => row[idColumn] === id);
};

// Each command names its table and returns the table's new rows, or throws a RunLogError.
const commands = {
  "add-agent": {
    args: ["agent-id", "role", "ticket", "branch", "worktree", "stuck-after"],
    section: "Agents",
    apply: (table, [id, role, ticket, branch, worktree, stuckAfter]) => {
      if (agentRowIndex(table, id) !== -1) throw new RunLogError(`Agent ${id} is already in the Agents table.`);
      const seqColumn = column(table, "Seq");
      const seq = Math.max(0, ...table.rows.map((row) => Number(row[seqColumn]) || 0)) + 1;
      return [
        ...table.rows,
        rowFrom(table, {
          Seq: String(seq).padStart(2, "0"),
          "Agent id": id,
          Role: role,
          Ticket: ticket,
          Branch: branch,
          Worktree: worktree,
          State: "running",
          Started: localDate(),
          "Stuck after": stuckAfter,
        }),
      ];
    },
  },
  "set-state": {
    args: ["agent-id", "state"],
    section: "Agents",
    apply: (table, [id, state]) => {
      const stateColumn = column(table, "State");
      const target = agentRowIndex(table, id);
      if (target === -1) throw new RunLogError(`No agent ${id} in the Agents table.`);
      return table.rows.map((row, i) => (i === target ? row.with(stateColumn, state) : row));
    },
  },
  "add-merge": {
    args: ["ticket", "branch", "kind", "sha", "suite"],
    section: "Merges",
    apply: (table, [ticket, branch, kind, sha, suite]) => [
      ...table.rows,
      rowFrom(table, { Ticket: ticket, Branch: branch, Kind: kind, Sha: sha, Suite: suite }),
    ],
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

const readLog = () => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") throw new RunLogError(`No file ${file}.`);
    throw error;
  }
};

try {
  const text = readLog();
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(eol);
  const heading = lines.indexOf(`## ${command.section}`);
  const header = lines.findIndex((line, i) => i > heading && line.startsWith("|"));
  const nextHeading = lines.findIndex((line, i) => i > heading && line.startsWith("## "));
  if (heading === -1 || header === -1 || (nextHeading !== -1 && header > nextHeading)) {
    throw new RunLogError(`No ${command.section} table in ${file}.`);
  }
  const firstRow = header + 2;
  let afterLastRow = firstRow;
  while (afterLastRow < lines.length && lines[afterLastRow].startsWith("|")) afterLastRow++;

  // A row the command returns unchanged is written back as its original line.
  const lineOfRow = new Map(lines.slice(firstRow, afterLastRow).map((line) => [cellsOf(line), line]));
  const table = { section: command.section, columns: cellsOf(lines[header]), rows: [...lineOfRow.keys()] };
  const rows = command.apply(table, args);
  lines.splice(firstRow, afterLastRow - firstRow, ...rows.map((row) => lineOfRow.get(row) ?? toLine(row)));
  writeFileSync(`${file}.tmp`, lines.join(eol));
  renameSync(`${file}.tmp`, file);
} catch (error) {
  if (!(error instanceof RunLogError)) throw error;
  console.error(`${error.message} Nothing changed in ${file}.`);
  process.exit(1);
}
